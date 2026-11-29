import type { Child, ChildInput } from "@/lib/types";
import { getSupabase } from "@/lib/supabase/client";
import type { FamilyStore, FeedbackInput } from "./store";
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
}
