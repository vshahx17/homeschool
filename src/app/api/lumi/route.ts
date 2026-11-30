/**
 * Ask Lumi: the only place the Claude API key is used. It never reaches the browser.
 *
 * POST body: { mode, age, grade, turns, coach? }   (no names or ids are sent)
 * Response: newline-delimited JSON events
 *   {"t":"delta","text":"..."}            streamed answer text
 *   {"t":"replace","text":"..."}          discard what was streamed and show this instead
 *   {"t":"done","category":"ok","flag":false,"reason":"..."}
 *
 * Environment (set in Vercel → Project → Settings → Environment Variables, never in code):
 *   ANTHROPIC_API_KEY   required
 *   LUMI_FAMILY_CODE    lets a device without a Supabase login use Lumi (entered once by a parent)
 */

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  CANNED,
  LIMITS,
  SCREEN_CATEGORIES,
  SCREEN_PROMPT,
  cleanAnswer,
  crisisSignal,
  findPersonalInfo,
  systemPrompt,
  toModelMessages,
  trimHistory,
  type ScreenCategory,
} from "@/lib/lumi/safety";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ANSWER_MODEL = "claude-opus-5-5";
const SCREEN_MODEL = "claude-haiku-5-5";

const Body = z.object({
  mode: z.enum(["curious", "coach"]),
  age: z.number().int().min(3).max(14),
  grade: z.string().max(8),
  turns: z.array(z.object({ role: z.enum(["child", "lumi"]), text: z.string().max(2000) })).min(1).max(40),
  coach: z
    .object({
      pearlTitle: z.string().max(200),
      bigIdea: z.string().max(1500),
      question: z.string().max(600).optional(),
      attempt: z.string().max(200).optional(),
      answer: z.string().max(300).optional(),
      hint: z.string().max(400).optional(),
    })
    .optional(),
});

const Screen = z.object({
  category: z.enum(SCREEN_CATEGORIES as [ScreenCategory, ...ScreenCategory[]]),
  reason: z.string(),
});

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());

// ---------------------------------------------------------------------------
// Who may call: a signed-in family (Supabase) or a device holding the family code.
// ---------------------------------------------------------------------------

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

async function caller(req: Request): Promise<string | null> {
  const code = process.env.LUMI_FAMILY_CODE;
  const sent = req.headers.get("x-lumi-code");
  if (code && sent && sameSecret(sent, code)) return "family-code";

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (url && anon && token) {
    const { data, error } = await createClient(url, anon, { auth: { persistSession: false } }).auth.getUser(token);
    if (!error && data.user) return `user:${data.user.id}`;
  }
  return null;
}

// Per-instance limits. Serverless instances don't share memory, so these are a backstop;
// the parent's daily limit is enforced in the app.
const hits = new Map<string, number[]>();
function overLimit(key: string): boolean {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < 86_400_000);
  const lastMinute = list.filter((t) => now - t < 60_000).length;
  if (lastMinute >= LIMITS.perMinute || list.length >= LIMITS.perDay) return true;
  list.push(now);
  hits.set(key, list);
  return false;
}

// ---------------------------------------------------------------------------

export async function GET() {
  return Response.json({
    ready: Boolean(process.env.ANTHROPIC_API_KEY),
    familyCode: Boolean(process.env.LUMI_FAMILY_CODE),
  });
}

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: "Lumi isn't set up yet." }, { status: 503 });

  const who = await caller(req);
  if (!who) return Response.json({ error: "Lumi needs a grown-up to sign in or enter the family code." }, { status: 401 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request." }, { status: 400 });
  const body = parsed.data;

  const turns = trimHistory(body.turns);
  const last = turns.at(-1);
  if (!last || last.role !== "child") return Response.json({ error: "Nothing to answer." }, { status: 400 });

  if (overLimit(who)) return fixed(CANNED.limit, "ok", false, "Server limit reached");
  if (last.text.length > LIMITS.maxChars) return fixed(CANNED.too_long, "ok", false, "Message too long");

  // 1. Local checks: nothing goes to the API if the child shared private details or is in crisis.
  if (crisisSignal(last.text)) return fixed(CANNED.safety_concern, "safety_concern", true, "Crisis words in the child's message");
  const pii = findPersonalInfo(last.text);
  if (pii.length) return fixed(CANNED.personal_info, "personal_info", true, `Tried to share: ${pii.join(", ")}`);

  // 2. Screening.
  let screen: z.infer<typeof Screen>;
  try {
    const transcript = turns.map((t) => `${t.role === "child" ? "Child" : "Lumi"}: ${t.text}`).join("\n");
    const res = await anthropic().messages.parse({
      model: SCREEN_MODEL,
      max_tokens: 1024,
      output_config: { effort: "low", format: zodOutputFormat(Screen) },
      system: SCREEN_PROMPT,
      messages: [{ role: "user", content: `<conversation>\n${transcript}\n</conversation>\nLabel the child's latest message.` }],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) {
      screen = { category: "off_limits", reason: "The screening model declined this message" };
    } else {
      screen = res.parsed_output;
    }
  } catch (err) {
    console.error("lumi screen failed", describe(err));
    // Fail closed: a child never gets an unscreened answer.
    return fixed(CANNED.unavailable, "ok", false, "Screening unavailable");
  }

  if (screen.category === "safety_concern") return fixed(CANNED.safety_concern, "safety_concern", true, screen.reason);
  if (screen.category === "personal_info") return fixed(CANNED.personal_info, "personal_info", true, screen.reason);
  if (screen.category === "off_limits") return fixed(CANNED.off_limits, "off_limits", true, screen.reason);

  // 3. Answer, streamed.
  const system = systemPrompt({ mode: body.mode, age: body.age, grade: body.grade, sensitive: screen.category === "sensitive", coach: body.coach });
  const encoder = new TextEncoder();
  const send = (c: ReadableStreamDefaultController, e: object) => c.enqueue(encoder.encode(JSON.stringify(e) + "\n"));

  const stream = new ReadableStream({
    async start(controller) {
      let text = "";
      try {
        const s = anthropic().beta.messages.stream({
          model: ANSWER_MODEL,
          max_tokens: 4000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: "low" },
          cache_control: { type: "ephemeral" },
          system,
          messages: toModelMessages(turns),
        });
        s.on("text", (delta) => {
          text += delta;
          send(controller, { t: "delta", text: delta });
        });
        const final = await s.finalMessage();
        if (final.stop_reason === "refusal") {
          send(controller, { t: "replace", text: CANNED.off_limits });
          send(controller, { t: "done", category: "off_limits", flag: true, reason: "The answering model declined" });
        } else {
          const clean = cleanAnswer(text);
          if (clean !== text) send(controller, { t: "replace", text: clean });
          send(controller, { t: "done", category: screen.category, flag: screen.category === "sensitive", reason: screen.reason });
        }
      } catch (err) {
        console.error("lumi answer failed", describe(err));
        send(controller, { t: "replace", text: CANNED.unavailable });
        send(controller, { t: "done", category: screen.category, flag: false, reason: "Answer failed" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}

function fixed(text: string, category: ScreenCategory, flag: boolean, reason: string) {
  const lines = [{ t: "replace", text }, { t: "done", category, flag, reason }].map((e) => JSON.stringify(e)).join("\n") + "\n";
  return new Response(lines, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}

function describe(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return "invalid API key";
  if (err instanceof Anthropic.RateLimitError) return "rate limited";
  if (err instanceof Anthropic.APIError) return `API error ${err.status}`;
  return err instanceof Error ? err.message : String(err);
}
