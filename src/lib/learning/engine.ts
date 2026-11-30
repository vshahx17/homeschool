/**
 * The adaptive engine in TypeScript.
 *
 * - Pacing rules mirror public.update_pacing / handle_pearl_attempt in
 *   supabase/migrations/20261129000100_adaptive_engine.sql, so on-device mode
 *   behaves exactly like the synced database.
 * - planDay() builds Today's ~75-minute queue from real Pearls, using each
 *   subject's pacing mode and difficulty target, due reviews and interests.
 * - computePlacement() turns Explorer Mission scores into a tier per subject.
 *
 * Pure functions, no React and no path aliases, so Node's test runner can import it.
 */
import type { Diagnostic, Pearl, SubjectCurriculum, SubjectSlug, Tier } from "../curriculum/types.ts";

export type PacingMode = "accelerate" | "steady" | "consolidate";
export type Mood = 1 | 2 | 3 | 4 | 5;

export type SubjectPacing = {
  mode: PacingMode;
  difficulty_target: number;
  accuracy_ema: number | null;
  mood_ema: number | null;
  signals_count: number;
  streak_high: number;
  streak_low: number;
  parent_override: PacingMode | null;
};

export type PearlProgress = {
  status: "mastered" | "needs_review";
  last_score: number;
  best_score: number;
  attempts: number;
  reinforcement_step: number;
  last_attempt_at: string;
};

export type Review = {
  id: string;
  source: "pearl" | "osce";
  slug: string;
  subject: SubjectSlug;
  kind: "remediation" | "reinforcement";
  due_date: string; // YYYY-MM-DD
  interval_days: number;
  trigger_score: number;
};

export type PlacementResult = {
  completed_at: string;
  tier: Tier;
  domain_percent: Record<string, number>;
  subjects: Record<SubjectSlug, { tier: Tier; percent: number; difficulty_target: number }>;
  executive_low: boolean;
  interests: string[];
};

export type LearningState = {
  pacing: Partial<Record<SubjectSlug, SubjectPacing>>;
  progress: Record<string, PearlProgress>;
  reviews: Review[];
  interests: string[];
  placement: PlacementResult | null;
  /**
   * Where each subject starts on the continuum (a chapter slug). Grades link into one path per
   * subject; the child's grade picks the default entry, and the parent can move it.
   */
  entry: Partial<Record<SubjectSlug, string>>;
  history: { at: string; kind: "pearl" | "osce" | "mood"; slug?: string; subject?: SubjectSlug; score?: number; mood?: Mood }[];
};

export const emptyLearningState = (): LearningState => ({ pacing: {}, progress: {}, reviews: [], interests: [], placement: null, entry: {}, history: [] });

const GRADE_ORDER = ["pre_k", "k", "1", "2", "3", "4", "5", "6", "7", "8"];

/** Index of the chapter a subject starts at (chapters before it are assumed known). */
export function entryIndex(subject: SubjectCurriculum, state: LearningState): number {
  const slug = state.entry?.[subject.subject];
  const i = slug ? subject.chapters.findIndex((c) => c.slug === slug) : -1;
  return i === -1 ? 0 : i;
}

/** Default entry: the first chapter of the child's grade (or the nearest grade that has content). */
export function gradeEntrySlug(subject: SubjectCurriculum, grade: string): string {
  const g = GRADE_ORDER.indexOf(grade);
  const ch = subject.chapters.find((c) => GRADE_ORDER.indexOf(c.grade ?? subject.grade_level) >= g) ?? subject.chapters[subject.chapters.length - 1];
  return ch.slug;
}

/** Fills in a grade-based entry for every subject the parent hasn't placed by hand. */
export function withGradeEntries(state: LearningState, subjects: SubjectCurriculum[], grade: string): LearningState {
  const entry = { ...(state.entry ?? {}) };
  for (const s of subjects) if (!entry[s.subject] || !s.chapters.some((c) => c.slug === entry[s.subject])) entry[s.subject] = gradeEntrySlug(s, grade);
  return { ...state, entry };
}

export function setEntry(state: LearningState, subject: SubjectSlug, chapterSlug: string | null): LearningState {
  const entry = { ...(state.entry ?? {}) };
  if (chapterSlug) entry[subject] = chapterSlug;
  else delete entry[subject];
  return { ...state, entry };
}

export const PASS_PERCENT = 75;
export const OSCE_PASS = 4;
const EMA = 0.3;
const LADDER = [3, 10, 30, 60, 120];

export function defaultPacing(target = 3): SubjectPacing {
  return { mode: "steady", difficulty_target: target, accuracy_ema: null, mood_ema: null, signals_count: 0, streak_high: 0, streak_low: 0, parent_override: null };
}

export function effectiveMode(p: SubjectPacing | undefined): PacingMode {
  return p?.parent_override ?? p?.mode ?? "steady";
}

export function reinforcementInterval(step: number, mode: PacingMode): number {
  const base = LADDER[Math.min(step, 4)];
  const mult = mode === "accelerate" ? 1.5 : mode === "consolidate" ? 0.6 : 1;
  return Math.max(2, Math.round(base * mult));
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const clampTarget = (n: number) => Math.min(5, Math.max(1, Math.round(n * 10) / 10));

/** Mirror of public.update_pacing. */
export function updatePacing(prev: SubjectPacing | undefined, score: number | null, mood: number | null): SubjectPacing {
  const r = { ...(prev ?? defaultPacing()) };
  if (score != null) r.accuracy_ema = r.accuracy_ema == null ? score : round2(EMA * score + (1 - EMA) * r.accuracy_ema);
  if (mood != null) r.mood_ema = r.mood_ema == null ? mood : round2(EMA * mood + (1 - EMA) * r.mood_ema);

  const strong = score != null && score >= 90 && (mood ?? r.mood_ema ?? 4) >= 4;
  const weak = (score != null && score < 60) || (mood != null && mood <= 2);
  r.streak_high = strong ? r.streak_high + 1 : weak ? 0 : r.streak_high;
  r.streak_low = weak ? r.streak_low + 1 : strong ? 0 : r.streak_low;

  let mode = r.mode;
  if (mood != null && mood <= 1) {
    mode = "consolidate";
    r.difficulty_target = clampTarget(r.difficulty_target - 0.5);
    r.streak_low = 0;
    r.streak_high = 0;
  } else if (r.streak_low >= 2) {
    mode = "consolidate";
    r.difficulty_target = clampTarget(r.difficulty_target - 0.5);
    r.streak_low = 0;
  } else if (r.streak_high >= 3) {
    mode = "accelerate";
    r.difficulty_target = clampTarget(r.difficulty_target + 0.5);
    r.streak_high = 0;
  } else if (r.mode !== "steady" && r.accuracy_ema != null && r.accuracy_ema >= 70 && r.accuracy_ema <= 90 && (r.mood_ema ?? 3) >= 3 && !strong && !weak) {
    mode = "steady";
  }
  r.mode = mode;
  r.signals_count += 1;
  return r;
}

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return isoDate(new Date(y, m - 1, d + days));
}

let idCounter = 0;
const newId = () => `r-${Date.now().toString(36)}-${(idCounter++).toString(36)}`;

/** Mirror of handle_pearl_attempt (+ handle_feedback_checkin when a mood is given). */
export function recordPearlResult(
  state: LearningState,
  input: { slug: string; subject: SubjectSlug; score: number; mood?: Mood | null; isReview?: boolean; at?: Date },
): LearningState {
  const at = input.at ?? new Date();
  const today = isoDate(at);
  const passed = input.score >= PASS_PERCENT;
  let pacing = updatePacing(state.pacing[input.subject], input.score, null);
  const mode = effectiveMode(pacing);
  const prev = state.progress[input.slug];
  const step = passed ? (prev?.reinforcement_step ?? 0) : 0;
  const interval = passed ? reinforcementInterval(step, mode) : 7;

  const progress: PearlProgress = {
    status: passed ? "mastered" : "needs_review",
    last_score: input.score,
    best_score: Math.max(prev?.best_score ?? 0, input.score),
    attempts: (prev?.attempts ?? 0) + 1,
    reinforcement_step: passed ? Math.min(step + 1, 4) : 0,
    last_attempt_at: at.toISOString(),
  };
  const reviews = state.reviews.filter((r) => !(r.source === "pearl" && r.slug === input.slug));
  reviews.push({ id: newId(), source: "pearl", slug: input.slug, subject: input.subject, kind: passed ? "reinforcement" : "remediation", due_date: addDays(today, interval), interval_days: interval, trigger_score: input.score });

  const history: LearningState["history"] = [...state.history, { at: at.toISOString(), kind: "pearl", slug: input.slug, subject: input.subject, score: input.score }];
  if (input.mood != null) {
    pacing = updatePacing(pacing, null, input.mood);
    history.push({ at: at.toISOString(), kind: "mood", slug: input.slug, subject: input.subject, mood: input.mood });
  }
  return { ...state, pacing: { ...state.pacing, [input.subject]: pacing }, progress: { ...state.progress, [input.slug]: progress }, reviews, history: history.slice(-500) };
}

/** OSCE: 3 criteria × 0–2. Under 4/6 comes back in 7 days. */
export function recordOsceResult(state: LearningState, input: { slug: string; subject: SubjectSlug; total: number; mood?: Mood | null; at?: Date }): LearningState {
  const at = input.at ?? new Date();
  let pacing = updatePacing(state.pacing[input.subject], (input.total / 6) * 100, null);
  if (input.mood != null) pacing = updatePacing(pacing, null, input.mood);
  const reviews = state.reviews.filter((r) => !(r.source === "osce" && r.slug === input.slug));
  if (input.total < OSCE_PASS) {
    reviews.push({ id: newId(), source: "osce", slug: input.slug, subject: input.subject, kind: "remediation", due_date: addDays(isoDate(at), 7), interval_days: 7, trigger_score: input.total });
  }
  return { ...state, pacing: { ...state.pacing, [input.subject]: pacing }, reviews, history: [...state.history, { at: at.toISOString(), kind: "osce" as const, slug: input.slug, subject: input.subject, score: input.total }].slice(-500) };
}

/** A whole-session smiley applies to every subject (a hard day slows everything down). */
export function recordSessionMood(state: LearningState, mood: Mood, subjects: SubjectSlug[], at = new Date()): LearningState {
  const pacing = { ...state.pacing };
  for (const s of subjects) if (pacing[s]) pacing[s] = updatePacing(pacing[s], null, mood);
  return { ...state, pacing, history: [...state.history, { at: at.toISOString(), kind: "mood" as const, mood }].slice(-500) };
}

export function setOverride(state: LearningState, subject: SubjectSlug, mode: PacingMode | null): LearningState {
  return { ...state, pacing: { ...state.pacing, [subject]: { ...(state.pacing[subject] ?? defaultPacing(targetFromPlacement(state, subject))), parent_override: mode } } };
}

function targetFromPlacement(state: LearningState, subject: SubjectSlug) {
  return state.placement?.subjects[subject]?.difficulty_target ?? 3;
}

// ---------------------------------------------------------------------------
// Placement from the Entry-Point Diagnostic
// ---------------------------------------------------------------------------

export type DiagnosticScores = Record<string, 0 | 1 | 2 | null | undefined>;

export function computePlacement(diagnostic: Diagnostic, scores: DiagnosticScores, interests: string[], at = new Date()): PlacementResult {
  const domainPercent: Record<string, number> = {};
  const domainScored: Record<string, number> = {};
  for (const day of diagnostic.days) {
    const items = day.items.filter((i) => !i.unscored);
    const scored = items.filter((i) => scores[i.key] != null);
    const got = scored.reduce((n, i) => n + (scores[i.key] ?? 0), 0);
    domainPercent[day.domain] = scored.length ? Math.round((got / (scored.length * 2)) * 100) : 0;
    domainScored[day.domain] = scored.length;
  }
  const { thresholds, subject_domains, tracks } = diagnostic.placement;
  const tierOf = (pct: number): Tier => (pct >= thresholds.tier_3_gifted ? "tier_3_gifted" : pct >= thresholds.tier_2_accelerated ? "tier_2_accelerated" : "tier_1_solid");
  // Only an observed Day 4 can lower the pace; an unscored day says nothing.
  const executiveLow = (domainScored.executive_curiosity ?? 0) > 0 && domainPercent.executive_curiosity < 50;
  const subjects = {} as PlacementResult["subjects"];
  for (const [slug, weights] of Object.entries(subject_domains) as [SubjectSlug, Record<string, number>][]) {
    const total = Object.values(weights).reduce((a, b) => a + b, 0);
    const pct = Math.round(Object.entries(weights).reduce((n, [d, w]) => n + (domainPercent[d] ?? 0) * w, 0) / total);
    const tier = tierOf(pct);
    const base = tracks.find((t) => t.tier === tier)!.difficulty_target;
    subjects[slug] = { tier, percent: pct, difficulty_target: Math.max(1, base - (executiveLow ? 0.5 : 0)) };
  }
  const academic = ["math_spatial", "language_verbal", "science_systems"];
  const overall = Math.round(academic.reduce((n, d) => n + (domainPercent[d] ?? 0), 0) / academic.length);
  return { completed_at: at.toISOString(), tier: tierOf(overall), domain_percent: domainPercent, subjects, executive_low: executiveLow, interests };
}

export function applyPlacement(state: LearningState, placement: PlacementResult): LearningState {
  const pacing = { ...state.pacing };
  for (const [slug, p] of Object.entries(placement.subjects) as [SubjectSlug, PlacementResult["subjects"][SubjectSlug]][]) {
    pacing[slug] = { ...(pacing[slug] ?? defaultPacing()), mode: "steady", difficulty_target: p.difficulty_target, streak_high: 0, streak_low: 0 };
  }
  return { ...state, placement, pacing, interests: [...new Set([...placement.interests, ...state.interests])] };
}

// ---------------------------------------------------------------------------
// Today's queue
// ---------------------------------------------------------------------------

export type PlanItem =
  | { kind: "spark"; minutes: number; title: string; detail: string }
  | { kind: "pearl"; minutes: number; subject: SubjectSlug; slug: string; title: string; reason: string; variant: "full" | "quick_check" | "stretch" }
  | { kind: "review"; minutes: number; subject: SubjectSlug; slug: string; source: "pearl" | "osce"; title: string; reason: string; reviewKind: Review["kind"] }
  | { kind: "osce"; minutes: number; subject: SubjectSlug; slug: string; title: string; reason: string }
  | { kind: "av_check"; minutes: number; title: string; detail: string; slugs: string[] }
  | { kind: "practice"; minutes: number; subject: SubjectSlug; slug: string; title: string; detail: string }
  | { kind: "mixed"; minutes: number; subject: SubjectSlug; slugs: string[]; title: string; detail: string }
  | { kind: "checkin"; minutes: number; title: string; detail: string };

export type PlanBlock = { label: string; subject?: SubjectSlug; items: PlanItem[]; minutes: number };
export type DayPlan = { date: string; weekend: boolean; rotating: SubjectSlug | null; osceDay: boolean; blocks: PlanBlock[]; minutes: number };

/** Mon ELA · Tue Science · Wed Digital · Thu ELA · Fri Humanities. Math every weekday. */
export const ROTATION: Record<number, SubjectSlug | null> = { 0: null, 1: "ela", 2: "science", 3: "digital", 4: "ela", 5: "humanities", 6: null };
export const OSCE_DAYS = new Set([3, 5]);

type Ctx = { subjects: SubjectCurriculum[]; state: LearningState; today: string; used: Set<string> };

function pearlsInOrder(s: SubjectCurriculum) {
  return s.chapters.flatMap((c, ci) => c.pearls.map((p) => ({ p, ci, chapter: c })));
}

function interestScore(p: Pearl, interests: string[]) {
  return p.interest_tags.filter((t) => interests.includes(t)).length;
}

function prereqsMet(p: Pearl, subject: SubjectCurriculum, state: LearningState, scheduled?: Set<string>) {
  // Pearls before the entry point are assumed known, so only later ones gate.
  const start = entryIndex(subject, state);
  const own = new Set(pearlsInOrder(subject).filter((x) => x.ci >= start).map((x) => x.p.slug));
  // Prerequisites inside the subject gate; ones from other subjects are advisory.
  // "Attempted" is enough to move on: a missed Pearl returns through the review queue
  // in 7 days, so the child is never stuck waiting.
  return p.prerequisites.filter((s) => own.has(s)).every((s) => state.progress[s] != null || scheduled?.has(s));
}

/** Index of the earliest chapter that still has an untried core Pearl (the one he's working in). */
export function currentChapterIndex(subject: SubjectCurriculum, state: LearningState) {
  const start = entryIndex(subject, state);
  const i = subject.chapters.findIndex((c, ci) => ci >= start && c.pearls.some((p) => p.is_core && state.progress[p.slug] == null));
  return i === -1 ? subject.chapters.length - 1 : i;
}

function dueReviews(ctx: Ctx, subject?: SubjectSlug) {
  return ctx.state.reviews
    .filter((r) => r.due_date <= ctx.today && (!subject || r.subject === subject) && !ctx.used.has(r.slug))
    .sort((a, b) => (a.kind === b.kind ? a.due_date.localeCompare(b.due_date) : a.kind === "remediation" ? -1 : 1));
}

function titleOf(ctx: Ctx, slug: string) {
  for (const s of ctx.subjects) for (const c of s.chapters) {
    const p = c.pearls.find((x) => x.slug === slug);
    if (p) return p.title;
    const o = c.osce_stations.find((x) => x.slug === slug);
    if (o) return o.title;
  }
  return slug;
}

function reviewItem(ctx: Ctx, r: Review): PlanItem {
  ctx.used.add(r.slug);
  return {
    kind: "review",
    minutes: 5,
    subject: r.subject,
    slug: r.slug,
    source: r.source,
    title: titleOf(ctx, r.slug),
    reviewKind: r.kind,
    reason: r.kind === "remediation" ? `Scored ${r.source === "osce" ? `${r.trigger_score}/6` : `${Math.round(r.trigger_score)}%`} last time, so it comes back as a 5-minute review.` : "Mastered earlier. A quick reinforcement so it sticks.",
  };
}

/** Choose the subject's Pearls for one block, honoring pacing mode and difficulty target. */
export function pickPearls(ctx: Ctx, subjectSlug: SubjectSlug, budget: number): PlanItem[] {
  const subject = ctx.subjects.find((s) => s.subject === subjectSlug);
  if (!subject) return [];
  const pacing = ctx.state.pacing[subjectSlug];
  const mode = effectiveMode(pacing);
  const target = pacing?.difficulty_target ?? ctx.state.placement?.subjects[subjectSlug]?.difficulty_target ?? 3;
  const items: PlanItem[] = [];
  let left = budget;

  // 1. Remediation for this subject always comes first (5 minutes).
  const due = dueReviews(ctx, subjectSlug).filter((r) => r.kind === "remediation");
  if (due.length && left >= 5) {
    items.push(reviewItem(ctx, due[0]));
    left -= 5;
  }

  const current = currentChapterIndex(subject, ctx.state);
  const start = entryIndex(subject, ctx.state);
  const today = new Set<string>();
  // Same-day prerequisites count when the pace allows two Pearls (accelerating only).
  const openNow = () =>
    pearlsInOrder(subject).filter(
      ({ p, ci }) => ci >= start && ci <= current && ctx.state.progress[p.slug] == null && !ctx.used.has(p.slug) && prereqsMet(p, subject, ctx.state, mode === "consolidate" ? undefined : today),
    );
  // One new idea per block keeps the load right; a second only when he's accelerating.
  const newPearlCap = mode === "accelerate" ? 2 : 1;
  let added = 0;
  let lastFull: Pearl | null = null;

  for (let guard = 0; guard < 12; guard++) {
    const p = openNow().find(({ p }) => p.is_core)?.p;
    if (!p || added >= newPearlCap) break;
    // Accelerating and the Pearl is well below his level: a 5-minute quick check instead of the full lesson.
    if (mode === "accelerate" && p.difficulty <= target - 1.5) {
      if (left < 5) break;
      items.push({ kind: "pearl", minutes: 5, subject: subjectSlug, slug: p.slug, title: p.title, variant: "quick_check", reason: `He's accelerating (level ${target}), so this easier Pearl is a 5-minute quick check. 90%+ marks it mastered and skips the lesson.` });
      ctx.used.add(p.slug);
      today.add(p.slug);
      left -= 5;
      continue;
    }
    if (p.minutes > left) break;
    const reason =
      mode === "consolidate"
        ? `Taking it slower after a tough patch. One Pearl only; start with the concrete step${p.difficulty > target + 0.5 ? " and expect to need hints" : ""}.`
        : mode === "accelerate"
          ? "Next new concept. He's been strong and happy, so the pace is up."
          : "Next Pearl in sequence.";
    items.push({ kind: "pearl", minutes: p.minutes, subject: subjectSlug, slug: p.slug, title: p.title, variant: "full", reason });
    ctx.used.add(p.slug);
    today.add(p.slug);
    lastFull = p;
    left -= p.minutes;
    added++;
  }
  const open = openNow();

  // Accelerate: add a stretch Pearl, favouring his interests.
  if (mode === "accelerate") {
    const stretch = open.filter(({ p }) => !p.is_core && !ctx.used.has(p.slug) && p.minutes <= left).sort((a, b) => interestScore(b.p, ctx.state.interests) - interestScore(a.p, ctx.state.interests));
    if (stretch[0]) {
      const p = stretch[0].p;
      const hit = p.interest_tags.filter((t) => ctx.state.interests.includes(t));
      items.push({ kind: "pearl", minutes: p.minutes, subject: subjectSlug, slug: p.slug, title: p.title, variant: "stretch", reason: `Stretch Pearl because he's accelerating${hit.length ? `, and it matches his interest in ${hit.join(" and ")}` : ""}.` });
      ctx.used.add(p.slug);
      left -= p.minutes;
    }
  }

  // Consolidate: rebuild confidence with a reinforcement review of something he owns.
  if (mode === "consolidate" && left >= 5) {
    left -= 5;
    const r = dueReviews(ctx, subjectSlug)[0];
    if (r) items.push(reviewItem(ctx, r));
    else {
      const owned = pearlsInOrder(subject).filter(({ p }) => ctx.state.progress[p.slug]?.status === "mastered" && !ctx.used.has(p.slug)).pop();
      if (owned) {
        items.push({ kind: "review", minutes: 5, subject: subjectSlug, slug: owned.p.slug, source: "pearl", title: owned.p.title, reviewKind: "reinforcement", reason: "A confidence win: a quick review of something he already knows." });
        ctx.used.add(owned.p.slug);
      } else left += 5;
    }
  }

  // The rest of the block is spaced, interleaved practice from earlier Pearls in this subject.
  const mixed = left >= 5 ? mixedPractice(ctx, subject, left) : null;
  if (mixed) {
    items.push(mixed);
    left -= mixed.minutes;
  }
  // Nothing learned yet to mix in: hands-on practice with today's Pearl, not more drill.
  if (!mixed && lastFull && left >= 5) {
    const detail = mode === "accelerate" && lastFull.extension ? `Go further: ${lastFull.extension}` : lastFull.spark.cpa ? `Hands-on: ${lastFull.spark.cpa.concrete}` : lastFull.extension ? `Challenge: ${lastFull.extension}` : "Talk it through: have him teach the idea back to you in his own words.";
    items.push({ kind: "practice", minutes: Math.min(left, 10), subject: subjectSlug, slug: lastFull.slug, title: `Practice: ${lastFull.title}`, detail });
  }
  return items;
}

/** Spacing targets in days: something from yesterday-ish, last week, last month and long ago. */
const SPACING = [2, 7, 21, 60];

/**
 * Mixed practice: one question each from up to 3 Pearls he has already learned in this subject,
 * spread across time (spacing) and across chapters (interleaving). Today's new Pearls are excluded.
 */
export function mixedPractice(ctx: Ctx, subject: SubjectCurriculum, budget: number): PlanItem | null {
  const lastSeen = new Map<string, string>();
  for (const h of ctx.state.history) if (h.kind === "pearl" && h.slug && h.at.slice(0, 10) < ctx.today && (lastSeen.get(h.slug) ?? "") < h.at) lastSeen.set(h.slug, h.at.slice(0, 10));
  const pool = pearlsInOrder(subject)
    .filter(({ p }) => !ctx.used.has(p.slug) && lastSeen.has(p.slug) && ctx.state.progress[p.slug] && ctx.state.progress[p.slug]!.status !== "needs_review")
    .map(({ p, ci }) => ({ p, ci, age: daysBetween(lastSeen.get(p.slug)!, ctx.today) }));
  if (!pool.length) return null;
  const count = Math.min(3, Math.floor(budget / 3), pool.length);
  const picked: typeof pool = [];
  for (const target of SPACING) {
    if (picked.length >= count) break;
    const best = pool
      .filter((x) => !picked.includes(x))
      // Prefer the closest age to the target, then a chapter we haven't picked yet.
      .sort((a, b) => Math.abs(a.age - target) - Math.abs(b.age - target) + (picked.some((x) => x.ci === a.ci) ? 3 : 0) - (picked.some((x) => x.ci === b.ci) ? 3 : 0))[0];
    if (best) picked.push(best);
  }
  const minutes = Math.min(budget, Math.max(5, picked.length * 3 + 1));
  return {
    kind: "mixed",
    minutes,
    subject: subject.subject,
    slugs: picked.map((x) => x.p.slug),
    title: "Mixed practice",
    detail: `One question each from ${picked.map((x) => x.p.title).join(", ")}. Mixing older ideas (spaced ${picked.map((x) => `${x.age}d`).join(" / ")}) builds lasting memory without re-teaching.`,
  };
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}

/** First OSCE station of the earliest chapter whose core Pearls are all mastered and whose station isn't passed yet. */
export function readyOsce(ctx: Ctx, preferred: SubjectSlug[]): PlanItem | null {
  const doneOsce = new Set(ctx.state.history.filter((h) => h.kind === "osce" && (h.score ?? 0) >= OSCE_PASS).map((h) => h.slug));
  const order = [...preferred, ...ctx.subjects.map((s) => s.subject).filter((s) => !preferred.includes(s))];
  for (const slug of order) {
    const s = ctx.subjects.find((x) => x.subject === slug);
    if (!s) continue;
    for (const ch of s.chapters.slice(entryIndex(s, ctx.state))) {
      const core = ch.pearls.filter((p) => p.is_core);
      if (!core.every((p) => ctx.state.progress[p.slug]?.status === "mastered")) break;
      const station = ch.osce_stations[0];
      if (!doneOsce.has(station.slug) && !ctx.used.has(station.slug)) {
        ctx.used.add(station.slug);
        return { kind: "osce", minutes: Math.max(10, station.minutes + 5), subject: slug, slug: station.slug, title: station.title, reason: `All core Pearls in "${ch.title}" are mastered. Time to apply them for real.` };
      }
    }
  }
  return null;
}

export function planDay(subjects: SubjectCurriculum[], state: LearningState, date: Date): DayPlan {
  const day = date.getDay();
  const today = isoDate(date);
  const ctx: Ctx = { subjects, state, today, used: new Set() };
  const rotating = ROTATION[day];
  const osceDay = OSCE_DAYS.has(day);
  const block = (label: string, items: PlanItem[], subject?: SubjectSlug): PlanBlock => ({ label, subject, items, minutes: items.reduce((n, i) => n + i.minutes, 0) });
  const checkin: PlanItem = { kind: "checkin", minutes: 1, title: "Smiley check-in", detail: "Ask how today felt on the 5-smiley scale. Every answer is thanked equally; a sad face slows tomorrow down." };

  if (!rotating) {
    const project = readyOsce(ctx, []);
    const due = dueReviews(ctx).slice(0, 2).map((r) => reviewItem(ctx, r));
    const items: PlanItem[] = [...due, project ?? { kind: "spark", minutes: 45, title: "Weekend deep dive (optional)", detail: "A hands-on build, museum, nature walk or family strategy game. Follow his curiosity." }, checkin];
    return { date: today, weekend: true, rotating: null, osceDay: false, blocks: [block("Weekend (optional)", items)], minutes: items.reduce((n, i) => n + i.minutes, 0) };
  }

  // 1. Warm-up: a reinforcement review if one is due (intermittent repetition), else a spark.
  const warm = dueReviews(ctx).find((r) => r.kind === "reinforcement");
  const spark: PlanItem = { kind: "spark", minutes: warm ? 5 : 10, title: "Decompression & spark", detail: "Snack, then one oral brain teaser or riddle. No screens." };
  const b1 = block("Warm-up", warm ? [spark, reviewItem(ctx, warm)] : [spark]);

  // 2. Math every day, 3. the rotating subject.
  const b2 = block("Core Pearl A: Math & Logic", pickPearls(ctx, "math", 25), "math");
  const rotName = subjects.find((s) => s.subject === rotating)?.title ?? rotating;
  const b3 = block(`Core Pearl B: ${rotName}`, pickPearls(ctx, rotating, 25), rotating);

  // 4. OSCE (Wed/Fri) when a chapter is ready, otherwise a mixed AV check of this week's work.
  const osce = osceDay ? readyOsce(ctx, ["math", rotating]) : null;
  const recent = [...new Set(state.history.filter((h) => h.kind === "pearl" && h.slug && h.at >= addDays(today, -7)).map((h) => h.slug!))];
  const b4 = block(
    osce ? "Junior OSCE station" : "Audio-visual check",
    osce
      ? [osce]
      : [{ kind: "av_check", minutes: 15, title: "Mixed AV check", detail: recent.length ? "Mix the review questions from this week's Pearls. Interleaving beats repeating one skill." : "A gamified quiz on today's Pearls.", slugs: recent.slice(-4) }],
  );
  const b5 = block("Close", [checkin]);
  const blocks = [b1, b2, b3, b4, b5].filter((b) => b.items.length);
  return { date: today, weekend: false, rotating, osceDay, blocks, minutes: blocks.reduce((n, b) => n + b.minutes, 0) };
}

/** Per-pearl status for the roadmap. */
export function pearlStatus(p: Pearl, chapterIndex: number, subject: SubjectCurriculum, state: LearningState): "mastered" | "needs_review" | "ready" | "locked" | "before_start" {
  const pr = state.progress[p.slug];
  if (pr) return pr.status;
  if (chapterIndex < entryIndex(subject, state)) return "before_start";
  return chapterIndex <= currentChapterIndex(subject, state) && prereqsMet(p, subject, state) ? "ready" : "locked";
}
