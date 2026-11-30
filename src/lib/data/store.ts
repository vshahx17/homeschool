import type { Child, ChildInput } from "@/lib/types";
import type { SubjectSlug } from "@/lib/curriculum/types";
import type { LearningState, Mood, PacingMode, PlacementResult } from "@/lib/learning/engine";

/**
 * Everything the app shell needs from storage. Two implementations:
 *  - LocalStore: works with no backend (demo / before Supabase keys are added)
 *  - SupabaseStore: synced across Mac + iPhone through Supabase
 */
export interface FamilyStore {
  readonly kind: "local" | "supabase";
  /** null when the family has not been set up yet (first run). */
  getFamily(): Promise<{ id: string; name: string } | null>;
  createFamily(name: string, pin: string): Promise<void>;
  listChildren(): Promise<Child[]>;
  saveChild(input: ChildInput): Promise<Child>;
  removeChild(id: string): Promise<void>;
  verifyPin(pin: string): Promise<boolean>;
  changePin(currentPin: string, newPin: string): Promise<void>;
  /** 5-smiley check-in (1 = very sad … 5 = very happy). Feeds the adaptive pacing engine. */
  recordFeedback(input: FeedbackInput): Promise<void>;

  // --- Learning (Sprint 2) -------------------------------------------------
  /** Pacing, progress, due reviews, interests and placement for one child. */
  getLearning(childId: string): Promise<LearningState>;
  /** Logs a Pearl's AV check (0–100) and optional smiley. Returns the updated state. */
  recordPearlResult(childId: string, input: { slug: string; subject: SubjectSlug; score: number; mood?: Mood | null; isReview?: boolean }): Promise<LearningState>;
  /** Logs an OSCE station (3 × 0–2) and optional smiley. */
  recordOsceResult(childId: string, input: { slug: string; subject: SubjectSlug; scores: { concept: number; transfer: number; articulation: number }; mood?: Mood | null; notes?: string }): Promise<LearningState>;
  /** Pin a subject's pacing (or null to let the engine decide). */
  setPacingOverride(childId: string, subject: SubjectSlug, mode: PacingMode | null): Promise<LearningState>;
  /** Move where a subject starts on the grade continuum (a chapter slug), or null for the grade default. */
  setEntry(childId: string, subject: SubjectSlug, chapterSlug: string | null): Promise<LearningState>;
  /** Saves a finished Entry-Point Diagnostic and applies its placement. */
  completeDiagnostic(childId: string, input: DiagnosticSubmission): Promise<LearningState>;

  // --- Lumi, the AI helper ---------------------------------------------------
  getLumiSettings(childId: string): Promise<LumiSettings>;
  saveLumiSettings(childId: string, settings: LumiSettings): Promise<void>;
  /** Every question and answer is kept for the parent to read. */
  logLumi(childId: string, entry: Omit<LumiLogEntry, "id" | "at" | "seen">): Promise<void>;
  listLumiLog(childId: string, limit?: number): Promise<LumiLogEntry[]>;
  markLumiSeen(childId: string, ids: string[]): Promise<void>;
}

export type LumiSettings = {
  /** Off until a parent turns it on. */
  enabled: boolean;
  /** Ask Lumi: the curiosity chat. */
  curious: boolean;
  /** Hints from Lumi inside lessons. */
  coach: boolean;
  /** Questions per day across both modes. */
  dailyLimit: number;
  /** Read Lumi's words aloud on the device. */
  readAloud: boolean;
};

export const DEFAULT_LUMI_SETTINGS: LumiSettings = { enabled: false, curious: true, coach: true, dailyLimit: 25, readAloud: true };

export type LumiLogEntry = {
  id: string;
  at: string;
  mode: "curious" | "coach";
  pearl_slug?: string | null;
  question: string;
  answer: string;
  category: "ok" | "sensitive" | "off_limits" | "safety_concern" | "personal_info";
  flagged: boolean;
  reason?: string | null;
  seen: boolean;
};

export type DiagnosticSubmission = {
  placement: PlacementResult;
  results: { day: number; domain: string; key: string; score: number | null; note?: string }[];
  summary?: string;
};

export type FeedbackInput = {
  childId: string;
  rating: 1 | 2 | 3 | 4 | 5;
  context: "pearl" | "osce" | "review" | "session" | "diagnostic";
  pearlId?: string;
  osceId?: string;
  note?: string;
};

export class PinLockedError extends Error {}
