/**
 * Curriculum content format. The JSON files in src/content/curriculum follow these
 * types; scripts/seed-curriculum.ts validates them and loads them into Supabase,
 * and the app bundles them so Mission Control works offline and before Supabase
 * is wired.
 *
 * Kept free of path aliases so the Node seeder can import it directly.
 */

export type SubjectSlug = "math" | "ela" | "science" | "humanities" | "digital";

export const SUBJECT_SLUGS: SubjectSlug[] = ["math", "ela", "science", "humanities", "digital"];

/** Matches the public.assessment_type enum. */
export type AssessmentType = "multiple_choice" | "drag_drop" | "balance_scale" | "voice_response" | "interactive_svg";

/** One question in a Pearl's Interactive AV Check (rendered by the Sprint 3 engine). */
export type AvItem =
  | { kind: "choice"; prompt: string; choices: string[]; answer: number; hint?: string; explain: string; visual?: string }
  | { kind: "number"; prompt: string; answer: number; unit?: string; hint?: string; explain: string; visual?: string }
  /** Drag the items into the correct order. `items` is listed in the correct order; the app shuffles it. */
  | { kind: "order"; prompt: string; items: string[]; hint?: string; explain: string }
  /** Drag each item into its bucket. */
  | { kind: "sort"; prompt: string; buckets: { label: string; items: string[] }[]; hint?: string; explain: string }
  /** Balance-scale algebra: find the unknown that keeps the scale level. */
  | { kind: "balance"; prompt: string; left: string; right: string; answer: number; hint?: string; explain: string }
  /** Spoken answer, recorded. Scored by the parent against `look_for` (each point met = credit). */
  | { kind: "voice"; prompt: string; look_for: string[] };

export type CpaSteps = { concrete: string; pictorial: string; abstract: string };

/**
 * One beat of Lumi's kid-level coaching, spoken to the child (not the parent).
 * say = Lumi explains or shows; do = a hands-on step the child does now; ask = a thinking question to answer aloud.
 */
export type CoachStep = { kind: "say" | "do" | "ask"; text: string };

export type Pearl = {
  slug: string;
  title: string;
  /** 1 = gentle … 5 = olympiad-style. The planner matches this to the subject's difficulty target. */
  difficulty: 1 | 2 | 3 | 4 | 5;
  /** false = stretch / enrichment Pearl, offered when the child is accelerating. */
  is_core: boolean;
  minutes: number;
  xp: number;
  concept_tags: string[];
  interest_tags: string[];
  /** Slugs of Pearls that should come first. */
  prerequisites: string[];
  /** Step 1: Concept Spark. */
  spark: {
    hook: string;
    concept: string;
    narration: string;
    cpa?: CpaSteps;
    parent_tip: string;
  };
  /**
   * Lumi's guided lesson in the child's own language: the "I do, we do" before the check.
   * When absent, the lesson player builds one from the spark (hook, idea, CPA steps).
   */
  coach?: CoachStep[];
  /** Step 2: Interactive AV Check. Under pass_percent queues a 5-minute review in 7 days. */
  check: { type: AssessmentType; pass_percent: number; items: AvItem[] };
  /** The 5-minute review / reinforcement version. */
  review: { minutes: number; items: AvItem[] };
  /** Optional "go further" challenge for an accelerating child. */
  extension?: string;
  /**
   * "full" = hand-built Pearl with CPA steps and a review set. "outline" = imported from the
   * year plan with its questions only; the review falls back to the check items until it's deepened.
   */
  depth?: "full" | "outline";
};

export type RubricCriterion = {
  key: "concept" | "transfer" | "articulation";
  label: string;
  prompt: string;
  max: 2;
  levels: { "0": string; "1": string; "2": string };
};

export type OsceStation = {
  slug: string;
  title: string;
  minutes: number;
  xp: number;
  setup: string;
  scenario_prompt: string;
  materials: string[];
  twist_question: string;
  rubric: RubricCriterion[];
  extension?: string;
};

export type Standard = { framework: string; ref: string };

export type Chapter = {
  slug: string;
  title: string;
  summary: string;
  big_idea: string;
  /** Grade this chapter belongs to on the continuum (filled in by the loader from the file). */
  grade?: string;
  /** Suggested school quarter (1–4) for pacing the year. The adaptive engine can move faster or slower. */
  quarter: 1 | 2 | 3 | 4;
  standards: Standard[];
  pearls: Pearl[];
  /** The first station is the main one; later ones are alternates (used for 7-day OSCE reviews). */
  osce_stations: OsceStation[];
};

export type SubjectCurriculum = {
  subject: SubjectSlug;
  grade_level: string;
  title: string;
  approach: string;
  chapters: Chapter[];
};

// ---------------------------------------------------------------------------
// Entry-Point Diagnostic
// ---------------------------------------------------------------------------

export type DiagnosticDomain = "math_spatial" | "language_verbal" | "science_systems" | "executive_curiosity";

export type DiagnosticItem = {
  key: string;
  title: string;
  minutes: number;
  materials: string[];
  /** What the parent says, word for word. */
  say: string;
  /** Expected answer, if there is one. */
  answer?: string;
  look_for: string[];
  scoring: { "0": string; "1": string; "2": string };
  /** Ask next if they scored 2 (find the ceiling). */
  probe_up?: string;
  /** Ask next if they scored 0 (find the floor, end on success). */
  probe_down?: string;
  /** Not scored (e.g. the interest inventory). */
  unscored?: boolean;
};

export type DiagnosticDay = {
  day: 1 | 2 | 3 | 4;
  domain: DiagnosticDomain;
  title: string;
  framing: string;
  minutes: number;
  passage?: { title: string; text: string };
  items: DiagnosticItem[];
};

export type Tier = "tier_1_solid" | "tier_2_accelerated" | "tier_3_gifted";

export type PlacementTrack = {
  tier: Tier;
  label: string;
  profile: string;
  difficulty_target: number;
  tracks: Record<SubjectSlug, string>;
};

export type InterestOption = { tag: string; label: string; emoji: string };

export type Diagnostic = {
  title: string;
  intro: string;
  ground_rules: string[];
  days: DiagnosticDay[];
  interests: InterestOption[];
  placement: {
    /** A domain score (as % of its max) at or above this reaches the tier. */
    thresholds: { tier_2_accelerated: number; tier_3_gifted: number };
    /** Which diagnostic domains feed each subject's starting tier, with weights. */
    subject_domains: Record<SubjectSlug, Partial<Record<DiagnosticDomain, number>>>;
    tracks: PlacementTrack[];
    /** How the executive-function day adjusts the starting pace. */
    executive_adjustment: string;
  };
};
