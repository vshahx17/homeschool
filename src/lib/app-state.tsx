"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import type { Child, ChildInput } from "@/lib/types";
import { getStore, PinLockedError, type FamilyStore, type FeedbackInput } from "@/lib/data";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";

const ACTIVE_CHILD_KEY = "lq:active-child";
const PARENT_UNLOCK_KEY = "lq:parent-unlocked-until";
/** Parent Mode re-locks after this long without activity. */
export const PARENT_UNLOCK_MS = 15 * 60_000;

type Status = "loading" | "needs-auth" | "needs-family" | "ready" | "error";

type AppState = {
  status: Status;
  error: string | null;
  backend: "local" | "supabase";
  store: FamilyStore;
  session: Session | null;
  family: { id: string; name: string } | null;
  childProfiles: Child[];
  activeChild: Child | null;
  selectChild: (id: string | null) => void;
  saveChild: (input: ChildInput) => Promise<Child>;
  removeChild: (id: string) => Promise<void>;
  createFamily: (name: string, pin: string) => Promise<void>;
  parentUnlocked: boolean;
  unlockParent: (pin: string) => Promise<"ok" | "wrong" | "locked">;
  lockParent: () => void;
  touchParent: () => void;
  changePin: (currentPin: string, newPin: string) => Promise<void>;
  signOut: () => Promise<void>;
  recordFeedback: (input: FeedbackInput) => Promise<void>;
  reload: () => Promise<void>;
};

const Ctx = createContext<AppState | null>(null);

function safeGet(storage: "local" | "session", key: string): string | null {
  try {
    return (storage === "local" ? window.localStorage : window.sessionStorage).getItem(key);
  } catch {
    return null;
  }
}
function safeSet(storage: "local" | "session", key: string, value: string | null) {
  try {
    const s = storage === "local" ? window.localStorage : window.sessionStorage;
    if (value === null) s.removeItem(key);
    else s.setItem(key, value);
  } catch {
    /* ignore */
  }
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const store = useMemo(() => getStore(), []);
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [family, setFamily] = useState<{ id: string; name: string } | null>(null);
  const [childProfiles, setChildProfiles] = useState<Child[]>([]);
  const [activeChildId, setActiveChildId] = useState<string | null>(null);
  const [unlockedUntil, setUnlockedUntil] = useState<number>(0);
  const [now, setNow] = useState<number>(() => Date.now());

  const reload = useCallback(async () => {
    try {
      setError(null);
      if (isSupabaseConfigured) {
        const { data } = await getSupabase().auth.getSession();
        setSession(data.session);
        if (!data.session) {
          setStatus("needs-auth");
          return;
        }
      }
      const fam = await store.getFamily();
      setFamily(fam);
      if (!fam) {
        setStatus("needs-family");
        return;
      }
      const kids = await store.listChildren();
      setChildProfiles(kids);
      const saved = safeGet("local", ACTIVE_CHILD_KEY);
      setActiveChildId(kids.some((k) => k.id === saved) ? saved : null);
      setStatus("ready");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus("error");
    }
  }, [store]);

  useEffect(() => {
    setUnlockedUntil(Number(safeGet("session", PARENT_UNLOCK_KEY) ?? 0));
    void reload();
    if (!isSupabaseConfigured) return;
    const { data } = getSupabase().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") void reload();
    });
    return () => data.subscription.unsubscribe();
  }, [reload]);

  // Tick so the Parent Mode unlock expires on its own.
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(t);
  }, []);

  const selectChild = useCallback((id: string | null) => {
    setActiveChildId(id);
    safeSet("local", ACTIVE_CHILD_KEY, id);
  }, []);

  const saveChild = useCallback(
    async (input: ChildInput) => {
      const saved = await store.saveChild(input);
      setChildProfiles(await store.listChildren());
      return saved;
    },
    [store],
  );

  const removeChild = useCallback(
    async (id: string) => {
      await store.removeChild(id);
      setChildProfiles(await store.listChildren());
      if (activeChildId === id) selectChild(null);
    },
    [store, activeChildId, selectChild],
  );

  const createFamily = useCallback(
    async (name: string, pin: string) => {
      await store.createFamily(name, pin);
      const until = Date.now() + PARENT_UNLOCK_MS;
      setUnlockedUntil(until);
      safeSet("session", PARENT_UNLOCK_KEY, String(until));
      await reload();
    },
    [store, reload],
  );

  const unlockParent = useCallback(
    async (pin: string): Promise<"ok" | "wrong" | "locked"> => {
      try {
        if (!(await store.verifyPin(pin))) return "wrong";
      } catch (e) {
        if (e instanceof PinLockedError) return "locked";
        throw e;
      }
      const until = Date.now() + PARENT_UNLOCK_MS;
      setUnlockedUntil(until);
      setNow(Date.now());
      safeSet("session", PARENT_UNLOCK_KEY, String(until));
      return "ok";
    },
    [store],
  );

  const lockParent = useCallback(() => {
    setUnlockedUntil(0);
    safeSet("session", PARENT_UNLOCK_KEY, null);
  }, []);

  const touchParent = useCallback(() => {
    setUnlockedUntil((prev) => {
      if (prev <= Date.now()) return prev;
      const until = Date.now() + PARENT_UNLOCK_MS;
      safeSet("session", PARENT_UNLOCK_KEY, String(until));
      return until;
    });
  }, []);

  const signOut = useCallback(async () => {
    lockParent();
    selectChild(null);
    if (isSupabaseConfigured) await getSupabase().auth.signOut();
    await reload();
  }, [lockParent, selectChild, reload]);

  const value: AppState = {
    status,
    error,
    backend: store.kind,
    store,
    session,
    family,
    childProfiles,
    activeChild: childProfiles.find((c) => c.id === activeChildId) ?? null,
    selectChild,
    saveChild,
    removeChild,
    createFamily,
    parentUnlocked: unlockedUntil > now,
    unlockParent,
    lockParent,
    touchParent,
    changePin: (a, b) => store.changePin(a, b),
    signOut,
    recordFeedback: (input) => store.recordFeedback(input),
    reload,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppState() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAppState must be used inside AppStateProvider");
  return ctx;
}
