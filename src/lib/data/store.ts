import type { Child, ChildInput } from "@/lib/types";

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
}

export type FeedbackInput = {
  childId: string;
  rating: 1 | 2 | 3 | 4 | 5;
  context: "pearl" | "osce" | "review" | "session" | "diagnostic";
  pearlId?: string;
  osceId?: string;
  note?: string;
};

export class PinLockedError extends Error {}
