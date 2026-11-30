import type { Child, ChildInput } from "@/lib/types";
import { SUBJECT_SLUGS, type SubjectSlug } from "@/lib/curriculum/types";
import * as engine from "@/lib/learning/engine";
import type { LearningState, Mood, PacingMode } from "@/lib/learning/engine";
import type { DiagnosticSubmission, FamilyStore, FeedbackInput, LumiLogEntry, LumiSettings } from "./store";
import { DEFAULT_LUMI_SETTINGS } from "./store";
import { PinLockedError } from "./store";

const KEY = "lq:local-family:v1";

type LocalState = {
  family: { id: string; name: string } | null;
  pinHash: string | null;
  pinSalt: string | null;
  failedAttempts: number;
  lockedUntil: number | null;
  children: Child[];
  feedback?: (FeedbackInput & { at: string })[];
};

const empty: LocalState = {
  family: null,
  pinHash: null,
  pinSalt: null,
  failedAttempts: 0,
  lockedUntil: null,
  children: [],
};

function read(): LocalState {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? { ...empty, ...(JSON.parse(raw) as LocalState) } : { ...empty };
  } catch {
    return { ...empty };
  }
}

function write(state: LocalState) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: the session still works in memory */
  }
}

function uuid() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

async function hashPin(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Non-secure context fallback (e.g. LAN IP over http). Local mode only.
  let h = 0;
  for (const b of data) h = (Math.imul(31, h) + b) | 0;
  return `weak-${h}`;
}

export function isValidPin(pin: string) {
  return /^[0-9]{4,8}$/.test(pin);
}

export class LocalStore implements FamilyStore {
  readonly kind = "local" as const;

  async getFamily() {
    return read().family;
  }

  async createFamily(name: string, pin: string) {
    if (!isValidPin(pin)) throw new Error("PIN must be 4–8 digits");
    const salt = uuid();
    const state = read();
    state.family = { id: uuid(), name };
    state.pinSalt = salt;
    state.pinHash = await hashPin(pin, salt);
    write(state);
  }

  async listChildren() {
    return read().children;
  }

  async saveChild(input: ChildInput) {
    const state = read();
    const existing = input.id ? state.children.find((c) => c.id === input.id) : undefined;
    const child: Child = {
      id: existing?.id ?? uuid(),
      xp_points: existing?.xp_points ?? 0,
      name: input.name.trim(),
      age: input.age,
      grade_level: input.grade_level,
      avatar_config: input.avatar_config,
    };
    state.children = existing
      ? state.children.map((c) => (c.id === child.id ? child : c))
      : [...state.children, child];
    write(state);
    return child;
  }

  async removeChild(id: string) {
    const state = read();
    state.children = state.children.filter((c) => c.id !== id);
    write(state);
  }

  async verifyPin(pin: string) {
    const state = read();
    if (state.lockedUntil && state.lockedUntil > Date.now()) {
      throw new PinLockedError("Too many attempts. Try again in a few minutes.");
    }
    if (!state.pinHash || !state.pinSalt) return false;
    const ok = (await hashPin(pin, state.pinSalt)) === state.pinHash;
    state.failedAttempts = ok ? 0 : state.failedAttempts + 1;
    state.lockedUntil = !ok && state.failedAttempts >= 5 ? Date.now() + 5 * 60_000 : null;
    write(state);
    return ok;
  }

  async changePin(currentPin: string, newPin: string) {
    if (!isValidPin(newPin)) throw new Error("PIN must be 4–8 digits");
    if (!(await this.verifyPin(currentPin))) throw new Error("Current PIN is incorrect");
    const state = read();
    state.pinSalt = uuid();
    state.pinHash = await hashPin(newPin, state.pinSalt);
    write(state);
  }

  async recordFeedback(input: FeedbackInput) {
    const state = read();
    state.feedback = [...(state.feedback ?? []), { ...input, at: new Date().toISOString() }].slice(-500);
    write(state);
    // Same as the database trigger: a whole-session smiley nudges every subject's pacing.
    if (input.context === "session") {
      const l = readLearning(input.childId);
      writeLearning(input.childId, engine.recordSessionMood(l, input.rating, SUBJECT_SLUGS.filter((s) => l.pacing[s])));
    }
  }

  async getLearning(childId: string) {
    return readLearning(childId);
  }

  async recordPearlResult(childId: string, input: { slug: string; subject: SubjectSlug; score: number; mood?: Mood | null; isReview?: boolean }) {
    return writeLearning(childId, engine.recordPearlResult(readLearning(childId), input));
  }

  async recordOsceResult(childId: string, input: { slug: string; subject: SubjectSlug; scores: { concept: number; transfer: number; articulation: number }; mood?: Mood | null }) {
    const total = input.scores.concept + input.scores.transfer + input.scores.articulation;
    return writeLearning(childId, engine.recordOsceResult(readLearning(childId), { slug: input.slug, subject: input.subject, total, mood: input.mood }));
  }

  async setPacingOverride(childId: string, subject: SubjectSlug, mode: PacingMode | null) {
    return writeLearning(childId, engine.setOverride(readLearning(childId), subject, mode));
  }

  async setEntry(childId: string, subject: SubjectSlug, chapterSlug: string | null) {
    return writeLearning(childId, engine.setEntry(readLearning(childId), subject, chapterSlug));
  }

  async completeDiagnostic(childId: string, input: DiagnosticSubmission) {
    return writeLearning(childId, engine.applyPlacement(readLearning(childId), input.placement));
  }

  async getLumiSettings(childId: string) {
    return { ...DEFAULT_LUMI_SETTINGS, ...readJson<Partial<LumiSettings>>(`lq:lumi-settings:${childId}:v1`, {}) };
  }

  async saveLumiSettings(childId: string, settings: LumiSettings) {
    writeJson(`lq:lumi-settings:${childId}:v1`, settings);
  }

  async logLumi(childId: string, entry: Omit<LumiLogEntry, "id" | "at" | "seen">) {
    const key = `lq:lumi-log:${childId}:v1`;
    const log = readJson<LumiLogEntry[]>(key, []);
    log.push({ ...entry, id: uuid(), at: new Date().toISOString(), seen: false });
    writeJson(key, log.slice(-500));
  }

  async listLumiLog(childId: string, limit = 200) {
    return readJson<LumiLogEntry[]>(`lq:lumi-log:${childId}:v1`, []).slice(-limit).reverse();
  }

  async markLumiSeen(childId: string, ids: string[]) {
    const key = `lq:lumi-log:${childId}:v1`;
    const set = new Set(ids);
    writeJson(key, readJson<LumiLogEntry[]>(key, []).map((e) => (set.has(e.id) ? { ...e, seen: true } : e)));
  }
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked */
  }
}

const learningKey = (childId: string) => `lq:learning:${childId}:v1`;

function readLearning(childId: string): LearningState {
  try {
    const raw = window.localStorage.getItem(learningKey(childId));
    return raw ? { ...engine.emptyLearningState(), ...(JSON.parse(raw) as LearningState) } : engine.emptyLearningState();
  } catch {
    return engine.emptyLearningState();
  }
}

function writeLearning(childId: string, state: LearningState): LearningState {
  try {
    window.localStorage.setItem(learningKey(childId), JSON.stringify(state));
  } catch {
    /* storage blocked: keep going in memory */
  }
  return state;
}
