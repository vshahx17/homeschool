/**
 * Turns a Pearl into Lumi's guided lesson for the child: a gradual release from
 * "I do" (Lumi shows) to "we do" (try together, with hints) to "you do" (on your own),
 * then the child explains the idea back and says how it felt.
 *
 *   wonder   the hook, as a question to think about first
 *   coach    Lumi's kid-voice steps (say / do / ask), when the Pearl has them
 *   learn    the big idea, with the hands-on and picture steps
 *   watch    Lumi solves the first question out loud (worked example)
 *   together the next question with a hint ladder, and Lumi's coaching on request
 *   solo     the rest, on their own
 *   sayback  the child explains the idea in their own words
 *   feel     the 5-smiley check, then the score is saved
 */

import type { AvItem, CoachStep, Pearl } from "../curriculum/types.ts";

export type LessonStep =
  | { type: "wonder"; text: string }
  | { type: "coach"; step: CoachStep }
  | { type: "learn"; text: string; hands?: string; picture?: string }
  | { type: "watch"; item: AvItem }
  | { type: "together"; item: AvItem }
  | { type: "solo"; item: AvItem; n: number; of: number }
  | { type: "sayback"; prompt: string; lookFor: string[] }
  | { type: "feel" };

/** Items the child can answer on screen. Voice items become the say-it-back step. */
export const isScorable = (i: AvItem) => i.kind !== "voice";

export function buildLesson(pearl: Pearl, opts: { review?: boolean } = {}): LessonStep[] {
  const items = opts.review && pearl.review.items.length ? pearl.review.items : pearl.check.items;
  const scorable = items.filter(isScorable);
  const voice = items.filter((i): i is Extract<AvItem, { kind: "voice" }> => i.kind === "voice");
  const steps: LessonStep[] = [];

  if (opts.review) {
    steps.push({ type: "wonder", text: `Remember "${pearl.title}"? Let's see what your brain kept!` });
    steps.push({ type: "learn", text: pearl.spark.concept });
    scorable.forEach((item, i) => steps.push({ type: "solo", item, n: i + 1, of: scorable.length }));
    steps.push({ type: "feel" });
    return steps;
  }

  steps.push({ type: "wonder", text: pearl.spark.hook });
  for (const step of pearl.coach ?? []) steps.push({ type: "coach", step });
  steps.push({ type: "learn", text: pearl.spark.concept, hands: pearl.coach?.length ? undefined : pearl.spark.cpa?.concrete, picture: pearl.coach?.length ? undefined : pearl.spark.cpa?.pictorial });

  const [first, second, ...rest] = scorable;
  if (first && scorable.length >= 3) steps.push({ type: "watch", item: first });
  const practice = scorable.length >= 3 ? [second, ...rest] : scorable;
  if (practice[0]) steps.push({ type: "together", item: practice[0] });
  const solo = practice.slice(1);
  solo.forEach((item, i) => steps.push({ type: "solo", item, n: i + 1, of: solo.length }));

  steps.push({
    type: "sayback",
    prompt: voice[0]?.prompt ?? `Teach it back! Tell your grown-up the big idea of "${pearl.title}" in your own words.`,
    lookFor: voice[0]?.look_for ?? [],
  });
  steps.push({ type: "feel" });
  return steps;
}

/** The answer in words, for Lumi's coaching (it steers hints and is never shown or said). */
export function answerText(item: AvItem): string {
  switch (item.kind) {
    case "choice":
      return item.choices[item.answer];
    case "number":
      return `${item.answer}${item.unit ? ` ${item.unit}` : ""}`;
    case "balance":
      return String(item.answer);
    case "order":
      return item.items.join(", then ");
    case "sort":
      return item.buckets.map((b) => `${b.label}: ${b.items.join(", ")}`).join("; ");
    case "voice":
      return item.look_for.join("; ");
  }
}

/** The child's attempt, in a form `checkAnswer` understands. */
export type Attempt = { kind: "choice"; index: number } | { kind: "number"; value: string } | { kind: "order"; items: string[] } | { kind: "sort"; placed: Record<string, string> };

export function checkAnswer(item: AvItem, a: Attempt): boolean {
  if (item.kind === "choice" && a.kind === "choice") return a.index === item.answer;
  if ((item.kind === "number" || item.kind === "balance") && a.kind === "number") {
    const v = Number(a.value.replace(/[,\s]/g, "").replace(/[^\d.\-]/g, ""));
    return a.value.trim() !== "" && Math.abs(v - item.answer) < 1e-9;
  }
  if (item.kind === "order" && a.kind === "order") return a.items.length === item.items.length && a.items.every((x, i) => x === item.items[i]);
  if (item.kind === "sort" && a.kind === "sort") return item.buckets.every((b) => b.items.every((x) => a.placed[x] === b.label));
  return false;
}

export function attemptText(item: AvItem, a: Attempt): string {
  if (a.kind === "choice" && item.kind === "choice") return item.choices[a.index] ?? "";
  if (a.kind === "number") return a.value;
  if (a.kind === "order") return a.items.join(", ");
  if (a.kind === "sort") return Object.entries(a.placed).map(([x, b]) => `${x} → ${b}`).join("; ");
  return "";
}

/** First try = 1, after a hint = 0.5, shown the answer = 0. Returns a 0–100 score. */
export function lessonScore(results: (0 | 0.5 | 1)[]): number {
  if (!results.length) return 100;
  return Math.round((results.reduce<number>((n, r) => n + r, 0) / results.length) * 100);
}
