import type { Child, ChildInput } from "@/lib/types";
import { getSupabase } from "@/lib/supabase/client";
import type { SubjectSlug, Tier } from "@/lib/curriculum/types";
import { emptyLearningState, type LearningState, type Mood, type PacingMode, type PearlProgress, type Review } from "@/lib/learning/engine";
import type { DiagnosticSubmission, FamilyStore, FeedbackInput, LumiLogEntry, LumiSettings } from "./store";
import { DEFAULT_LUMI_SETTINGS } from "./store";
import { PinLockedError } from "./store";

const CHILD_COLUMNS = "id, name, age, grade_level, avatar_config, xp_points";

export class SupabaseStore implements FamilyStore {
  readonly kind = "supabase" as const;
  private family: { id: string; name: string } | null = null;

  private get db() {
    return getSupabase();
  }

  async getFamily() {
    if (this.family) return this.family;
    const { data, error } = await this.db
      .from("families")
      .select("id, name")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    this.family = data;
    return data;
  }

  private async familyId() {
    const fam = await this.getFamily();
    if (!fam) throw new Error("Family not set up yet");
    return fam.id;
  }

  async createFamily(name: string, pin: string) {
    const { error } = await this.db.rpc("create_family", { p_name: name, p_pin: pin });
    if (error) throw error;
    this.family = null;
  }

  async listChildren() {
    const { data, error } = await this.db
      .from("children")
      .select(CHILD_COLUMNS)
      .eq("is_archived", false)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data ?? []) as Child[];
  }

  async saveChild(input: ChildInput) {
    const row = {
      name: input.name.trim(),
      age: input.age,
      grade_level: input.grade_level,
      avatar_config: input.avatar_config,
    };
    const query = input.id
      ? this.db.from("children").update(row).eq("id", input.id)
      : this.db.from("children").insert({ ...row, family_id: await this.familyId() });
    const { data, error } = await query.select(CHILD_COLUMNS).single();
    if (error) throw error;
    return data as Child;
  }

  async removeChild(id: string) {
    // Archive rather than delete, so a child's learning history is never lost by a mis-tap.
    const { error } = await this.db.from("children").update({ is_archived: true }).eq("id", id);
    if (error) throw error;
  }

  async verifyPin(pin: string) {
    const { data, error } = await this.db.rpc("verify_parent_pin", {
      p_family_id: await this.familyId(),
      p_pin: pin,
    });
    if (error) {
      if (error.code === "P0001") throw new PinLockedError(error.message);
      throw error;
    }
    return data === true;
  }

  async changePin(currentPin: string, newPin: string) {
    const { error } = await this.db.rpc("set_parent_pin", {
      p_family_id: await this.familyId(),
      p_current_pin: currentPin,
      p_new_pin: newPin,
    });
    if (error) throw new Error(error.message);
  }

  async recordFeedback(input: FeedbackInput) {
    const { error } = await this.db.from("feedback_checkins").insert({
      child_id: input.childId,
      rating: input.rating,
      context: input.context,
      pearl_id: input.pearlId ?? null,
      osce_id: input.osceId ?? null,
      note: input.note ?? null,
    });
    if (error) throw error;
  }

  // ---------------------------------------------------------------------------
  // Learning. The database triggers run the adaptive engine; we write signals
  // (attempts, OSCE logs, check-ins) and read the resulting state back.
  // ---------------------------------------------------------------------------

  private idCache = new Map<string, string>();

  private async idOf(table: "pearls" | "osce_stations" | "subjects", slug: string) {
    const k = `${table}:${slug}`;
    const hit = this.idCache.get(k);
    if (hit) return hit;
    const { data, error } = await this.db.from(table).select("id").eq("slug", slug).single();
    if (error) throw new Error(`"${slug}" isn't in the database yet. Run the curriculum seeder (npm run seed:sql).`);
    this.idCache.set(k, data.id);
    return data.id as string;
  }

  async getLearning(childId: string): Promise<LearningState> {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const [pacing, progress, reviews, interests, diag, attempts, osce] = await Promise.all([
      this.db.from("child_subject_pacing").select("mode, difficulty_target, accuracy_ema, mood_ema, signals_count, streak_high, streak_low, parent_override, entry_chapter_slug, subjects(slug)").eq("child_id", childId),
      this.db.from("student_progress").select("status, av_score, best_score, attempts, reinforcement_step, last_attempt_at, pearls(slug)").eq("child_id", childId),
      this.db
        .from("review_queue")
        .select("id, source, kind, due_date, interval_days, trigger_score, pearls(slug, chapters(subjects(slug))), osce_stations(slug, chapters(subjects(slug)))")
        .eq("child_id", childId)
        .eq("status", "pending"),
      this.db.from("child_interests").select("tag, weight").eq("child_id", childId).order("weight", { ascending: false }),
      this.db
        .from("diagnostic_sessions")
        .select("completed_at, recommended_tier, domain_scores, subject_placements, interests")
        .eq("child_id", childId)
        .not("completed_at", "is", null)
        .order("completed_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      this.db.from("pearl_attempts").select("score_percent, attempted_at, pearls(slug, chapters(subjects(slug)))").eq("child_id", childId).gte("attempted_at", since),
      this.db.from("osce_logs").select("total_score, performed_at, osce_stations(slug, chapters(subjects(slug)))").eq("child_id", childId),
    ]);
    for (const r of [pacing, progress, reviews, interests, diag, attempts, osce]) if (r.error) throw r.error;

    type Nest = { slug: string; chapters?: { subjects?: { slug: string } | null } | null } | null;
    const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));
    const subjectOf = (n: Nest) => one(one(n?.chapters)?.subjects)?.slug as SubjectSlug | undefined;

    const state = emptyLearningState();
    for (const row of pacing.data ?? []) {
      const slug = one(row.subjects as unknown as { slug: string } | null)?.slug as SubjectSlug | undefined;
      if (!slug) continue;
      state.pacing[slug] = {
        mode: row.mode as PacingMode,
        difficulty_target: Number(row.difficulty_target),
        accuracy_ema: row.accuracy_ema == null ? null : Number(row.accuracy_ema),
        mood_ema: row.mood_ema == null ? null : Number(row.mood_ema),
        signals_count: row.signals_count,
        streak_high: row.streak_high,
        streak_low: row.streak_low,
        parent_override: (row.parent_override as PacingMode | null) ?? null,
      };
      if (row.entry_chapter_slug) state.entry[slug] = row.entry_chapter_slug;
    }
    for (const row of progress.data ?? []) {
      const slug = one(row.pearls as unknown as { slug: string } | null)?.slug;
      if (!slug || (row.status !== "mastered" && row.status !== "needs_review")) continue;
      state.progress[slug] = {
        status: row.status as PearlProgress["status"],
        last_score: Number(row.av_score ?? 0),
        best_score: Number(row.best_score ?? 0),
        attempts: row.attempts,
        reinforcement_step: row.reinforcement_step,
        last_attempt_at: row.last_attempt_at ?? new Date().toISOString(),
      };
    }
    for (const row of reviews.data ?? []) {
      const item = (one(row.pearls as unknown as Nest) ?? one(row.osce_stations as unknown as Nest)) as Nest;
      const subject = subjectOf(item);
      if (!item?.slug || !subject) continue;
      state.reviews.push({ id: row.id, source: row.source as Review["source"], slug: item.slug, subject, kind: row.kind as Review["kind"], due_date: row.due_date, interval_days: row.interval_days, trigger_score: Number(row.trigger_score) });
    }
    state.interests = (interests.data ?? []).map((r) => r.tag);
    if (diag.data?.recommended_tier) {
      state.placement = {
        completed_at: diag.data.completed_at!,
        tier: diag.data.recommended_tier as Tier,
        domain_percent: diag.data.domain_scores ?? {},
        subjects: diag.data.subject_placements ?? {},
        executive_low: false,
        interests: diag.data.interests ?? [],
      };
    }
    for (const row of attempts.data ?? []) {
      const p = one(row.pearls as unknown as Nest);
      if (p?.slug) state.history.push({ at: row.attempted_at, kind: "pearl", slug: p.slug, subject: subjectOf(p), score: Number(row.score_percent) });
    }
    for (const row of osce.data ?? []) {
      const o = one(row.osce_stations as unknown as Nest);
      if (o?.slug) state.history.push({ at: row.performed_at, kind: "osce", slug: o.slug, subject: subjectOf(o), score: row.total_score ?? 0 });
    }
    state.history.sort((a, b) => a.at.localeCompare(b.at));
    return state;
  }

  async recordPearlResult(childId: string, input: { slug: string; subject: SubjectSlug; score: number; mood?: Mood | null; isReview?: boolean }) {
    const pearlId = await this.idOf("pearls", input.slug);
    const { error } = await this.db.from("pearl_attempts").insert({ child_id: childId, pearl_id: pearlId, score_percent: input.score, is_review: input.isReview ?? false });
    if (error) throw error;
    if (input.mood != null) await this.recordFeedback({ childId, rating: input.mood, context: input.isReview ? "review" : "pearl", pearlId });
    return this.getLearning(childId);
  }

  async recordOsceResult(childId: string, input: { slug: string; subject: SubjectSlug; scores: { concept: number; transfer: number; articulation: number }; mood?: Mood | null; notes?: string }) {
    const osceId = await this.idOf("osce_stations", input.slug);
    const { error } = await this.db.from("osce_logs").insert({
      child_id: childId,
      osce_id: osceId,
      concept_score: input.scores.concept,
      transfer_score: input.scores.transfer,
      articulation_score: input.scores.articulation,
      parent_notes: input.notes ?? null,
    });
    if (error) throw error;
    if (input.mood != null) await this.recordFeedback({ childId, rating: input.mood, context: "osce", osceId });
    return this.getLearning(childId);
  }

  async setPacingOverride(childId: string, subject: SubjectSlug, mode: PacingMode | null) {
    const subjectId = await this.idOf("subjects", subject);
    const { error } = await this.db
      .from("child_subject_pacing")
      .upsert({ child_id: childId, subject_id: subjectId, parent_override: mode }, { onConflict: "child_id,subject_id" });
    if (error) throw error;
    return this.getLearning(childId);
  }

  async setEntry(childId: string, subject: SubjectSlug, chapterSlug: string | null) {
    const subjectId = await this.idOf("subjects", subject);
    const { error } = await this.db
      .from("child_subject_pacing")
      .upsert({ child_id: childId, subject_id: subjectId, entry_chapter_slug: chapterSlug }, { onConflict: "child_id,subject_id" });
    if (error) throw error;
    return this.getLearning(childId);
  }

  async completeDiagnostic(childId: string, input: DiagnosticSubmission) {
    const p = input.placement;
    const { data, error } = await this.db
      .from("diagnostic_sessions")
      .insert({
        child_id: childId,
        completed_at: p.completed_at,
        recommended_tier: p.tier,
        parent_summary: input.summary ?? null,
        domain_scores: p.domain_percent,
        subject_placements: p.subjects,
        interests: p.interests,
      })
      .select("id")
      .single();
    if (error) throw error;
    const rows = input.results.map((r) => ({ session_id: data.id, day_number: r.day, domain: r.domain, item_key: r.key, score: r.score, observation: r.note ?? null }));
    if (rows.length) {
      const res = await this.db.from("diagnostic_results").insert(rows);
      if (res.error) throw res.error;
    }
    const rpc = await this.db.rpc("apply_diagnostic_placement", { p_session_id: data.id });
    if (rpc.error) throw rpc.error;
    return this.getLearning(childId);
  }

  // ---------------------------------------------------------------------------
  // Lumi
  // ---------------------------------------------------------------------------

  async getLumiSettings(childId: string): Promise<LumiSettings> {
    const { data, error } = await this.db.from("children").select("lumi_settings").eq("id", childId).single();
    if (error) throw error;
    return { ...DEFAULT_LUMI_SETTINGS, ...((data?.lumi_settings as Partial<LumiSettings>) ?? {}) };
  }

  async saveLumiSettings(childId: string, settings: LumiSettings) {
    const { error } = await this.db.from("children").update({ lumi_settings: settings }).eq("id", childId);
    if (error) throw error;
  }

  async logLumi(childId: string, entry: Omit<LumiLogEntry, "id" | "at" | "seen">) {
    const { error } = await this.db.from("lumi_messages").insert({
      child_id: childId,
      mode: entry.mode,
      pearl_slug: entry.pearl_slug ?? null,
      question: entry.question.slice(0, 2000),
      answer: entry.answer.slice(0, 8000),
      category: entry.category,
      flagged: entry.flagged,
      reason: entry.reason ?? null,
    });
    if (error) throw error;
  }

  async listLumiLog(childId: string, limit = 200): Promise<LumiLogEntry[]> {
    const { data, error } = await this.db
      .from("lumi_messages")
      .select("id, created_at, mode, pearl_slug, question, answer, category, flagged, reason, seen_by_parent")
      .eq("child_id", childId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: r.id,
      at: r.created_at,
      mode: r.mode,
      pearl_slug: r.pearl_slug,
      question: r.question,
      answer: r.answer,
      category: r.category,
      flagged: r.flagged,
      reason: r.reason,
      seen: r.seen_by_parent,
    }));
  }

  async markLumiSeen(childId: string, ids: string[]) {
    if (!ids.length) return;
    const { error } = await this.db.from("lumi_messages").update({ seen_by_parent: true }).eq("child_id", childId).in("id", ids);
    if (error) throw error;
  }
}
