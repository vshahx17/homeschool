"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, PageTitle } from "@/components/parent/Card";
import { useAppState } from "@/lib/app-state";
import { DEFAULT_LUMI_SETTINGS, type LumiLogEntry, type LumiSettings } from "@/lib/data";
import { getFamilyCode, lumiServerStatus, setFamilyCode } from "@/lib/lumi/use-lumi";
import { isSupabaseConfigured } from "@/lib/supabase/client";

const CATEGORY: Record<LumiLogEntry["category"], { label: string; tone: string }> = {
  ok: { label: "OK", tone: "bg-paper text-ink-soft ring-line" },
  sensitive: { label: "Sensitive topic", tone: "bg-amber-island/15 text-ink ring-amber-island/40" },
  off_limits: { label: "Off limits", tone: "bg-coral-island/15 text-ink ring-coral-island/40" },
  safety_concern: { label: "Safety concern", tone: "bg-coral-island/30 text-ink ring-coral-island font-semibold" },
  personal_info: { label: "Personal info", tone: "bg-violet-island/15 text-ink ring-violet-island/40" },
};

function Toggle({ label, detail, on, onChange, disabled }: { label: string; detail: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`flex items-start justify-between gap-4 py-3 ${disabled ? "opacity-50" : ""}`}>
      <span>
        <span className="block font-medium">{label}</span>
        <span className="text-sm text-ink-soft">{detail}</span>
      </span>
      <input type="checkbox" className="mt-1 h-5 w-5 accent-[var(--color-accent)]" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export default function LumiControls() {
  const { activeChild, store } = useAppState();
  const childId = activeChild?.id;
  const [settings, setSettings] = useState<LumiSettings>(DEFAULT_LUMI_SETTINGS);
  const [log, setLog] = useState<LumiLogEntry[]>([]);
  const [server, setServer] = useState<{ ready: boolean; familyCode: boolean } | null>(null);
  const [code, setCode] = useState("");
  const [codeSaved, setCodeSaved] = useState(false);
  const [filter, setFilter] = useState<"all" | "flagged">("all");

  const reload = useCallback(async () => {
    if (!childId) return;
    setSettings(await store.getLumiSettings(childId).catch(() => DEFAULT_LUMI_SETTINGS));
    setLog(await store.listLumiLog(childId).catch(() => []));
  }, [childId, store]);

  useEffect(() => {
    reload();
    lumiServerStatus().then(setServer);
    setCode(getFamilyCode());
  }, [reload]);

  const save = async (patch: Partial<LumiSettings>) => {
    if (!childId) return;
    const next = { ...settings, ...patch };
    setSettings(next);
    await store.saveLumiSettings(childId, next);
  };

  const unseen = log.filter((e) => e.flagged && !e.seen);
  const shown = filter === "flagged" ? log.filter((e) => e.flagged) : log;

  return (
    <>
      <PageTitle title="Lumi, the AI helper" subtitle={activeChild ? `Settings and conversations for ${activeChild.name}` : "Pick a child on the home screen first."} />

      {unseen.length > 0 && (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl bg-coral-island/15 p-4 ring-1 ring-coral-island/40">
          <p>
            <strong>{unseen.length}</strong> flagged {unseen.length === 1 ? "message needs" : "messages need"} your attention.
          </p>
          <button
            type="button"
            className="rounded-xl bg-white px-3 py-2 text-sm font-medium ring-1 ring-line"
            onClick={async () => {
              if (!childId) return;
              await store.markLumiSeen(childId, unseen.map((e) => e.id));
              reload();
            }}
          >
            Mark as read
          </button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <Card
          title="Conversations"
          aside={
            <div className="flex gap-1 text-sm">
              {(["all", "flagged"] as const).map((f) => (
                <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-full px-3 py-1 ring-1 ${filter === f ? "bg-accent text-white ring-accent" : "ring-line"}`}>
                  {f === "all" ? "All" : "Flagged"}
                </button>
              ))}
            </div>
          }
        >
          {shown.length === 0 ? (
            <p className="text-sm text-ink-soft">Nothing yet. Every question {activeChild?.name ?? "your child"} asks Lumi, and every answer, will show up here.</p>
          ) : (
            <ul className="space-y-3">
              {shown.map((e) => (
                <li key={e.id} className={`rounded-xl p-3 ring-1 ${e.flagged && !e.seen ? "bg-coral-island/5 ring-coral-island/40" : "bg-paper ring-line"}`}>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                    <span>{new Date(e.at).toLocaleString()}</span>
                    <span>· {e.mode === "coach" ? `Lesson hint${e.pearl_slug ? ` (${e.pearl_slug})` : ""}` : "Ask Lumi"}</span>
                    <span className={`rounded-full px-2 py-0.5 ring-1 ${CATEGORY[e.category].tone}`}>{CATEGORY[e.category].label}</span>
                  </div>
                  <p className="mt-2">
                    <span className="font-medium">Asked:</span> {e.question}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-ink-soft">
                    <span className="font-medium text-ink">Lumi:</span> {e.answer}
                  </p>
                  {e.reason && e.category !== "ok" && <p className="mt-1 text-xs text-ink-soft">Why it was flagged: {e.reason}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-5">
          <Card title={`Controls${activeChild ? ` for ${activeChild.name}` : ""}`}>
            <div className="divide-y divide-line">
              <Toggle label="Turn Lumi on" detail="Off until you switch it on. Applies to this child only." on={settings.enabled} onChange={(v) => save({ enabled: v })} disabled={!childId} />
              <Toggle label="Ask Lumi (curiosity chat)" detail="Answers 'why' and 'how' questions at their level." on={settings.curious} onChange={(v) => save({ curious: v })} disabled={!settings.enabled} />
              <Toggle label="Hints during lessons" detail="Coaching questions when stuck. Lumi never gives the answer." on={settings.coach} onChange={(v) => save({ coach: v })} disabled={!settings.enabled} />
              <Toggle label="Read aloud" detail="Uses this device's voice." on={settings.readAloud} onChange={(v) => save({ readAloud: v })} />
              <label className="flex items-center justify-between gap-4 py-3">
                <span>
                  <span className="block font-medium">Questions per day</span>
                  <span className="text-sm text-ink-soft">Across chat and lesson hints.</span>
                </span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={settings.dailyLimit}
                  onChange={(e) => save({ dailyLimit: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })}
                  className="h-10 w-20 rounded-lg px-2 text-center ring-1 ring-line"
                />
              </label>
            </div>
          </Card>

          <Card title="Connection">
            {server === null ? (
              <p className="text-sm text-ink-soft">Checking…</p>
            ) : server.ready ? (
              <p className="text-sm">✅ The Claude API key is set on the server.</p>
            ) : (
              <p className="text-sm">
                ⚠️ Lumi isn&apos;t connected yet. Add <code className="rounded bg-paper px-1">ANTHROPIC_API_KEY</code> in your hosting settings (Vercel → Project → Settings → Environment Variables), then redeploy. The key stays on the server and never reaches this device.
              </p>
            )}
            {!isSupabaseConfigured && (
              <form
                className="mt-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  setFamilyCode(code.trim());
                  setCodeSaved(true);
                }}
              >
                <p className="text-sm text-ink-soft">
                  This device isn&apos;t signed in to a family account, so it needs the family code you set as <code className="rounded bg-paper px-1">LUMI_FAMILY_CODE</code>. It stops strangers who find the app&apos;s address from using your key.
                </p>
                <div className="mt-2 flex gap-2">
                  <input type="password" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Family code" className="h-10 min-w-0 flex-1 rounded-lg px-3 ring-1 ring-line" />
                  <button type="submit" className="rounded-lg bg-accent px-3 text-sm font-semibold text-white">
                    Save
                  </button>
                </div>
                {codeSaved && <p className="mt-1 text-xs text-ink-soft">Saved on this device.</p>}
              </form>
            )}
          </Card>

          <Card title="How Lumi keeps kids safe">
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-soft">
              <li>Every message is screened first. Off-limits topics get a kind redirect; sensitive ones get a short, gentle answer and a nudge to talk to you.</li>
              <li>Messages with personal details (address, phone, email, full name, school) are blocked before they leave the app.</li>
              <li>Words about self-harm, being hurt, or strangers online get a caring &quot;tell a grown-up now&quot; reply and are flagged here.</li>
              <li>Lumi is told it&apos;s a computer helper, never asks for secrets, suggests only safe home activities, and shows no links.</li>
              <li>In lessons Lumi coaches with questions and never gives the answer.</li>
              <li>Your child&apos;s name is never sent; only age and grade, so answers fit their level.</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
