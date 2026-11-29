import { isSupabaseConfigured } from "@/lib/supabase/client";
import { LocalStore } from "./local-store";
import type { FamilyStore } from "./store";
import { SupabaseStore } from "./supabase-store";

let store: FamilyStore | null = null;

export function getStore(): FamilyStore {
  store ??= isSupabaseConfigured ? new SupabaseStore() : new LocalStore();
  return store;
}

export * from "./store";
