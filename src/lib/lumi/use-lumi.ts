"use client";

import { useCallback, useEffect, useState } from "react";
import { useAppState } from "@/lib/app-state";
import { DEFAULT_LUMI_SETTINGS, type LumiSettings } from "@/lib/data";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { CANNED, type CoachContext, type LumiMode, type LumiTurn, type ScreenCategory } from "./safety";

const CODE_KEY = "lq:lumi-code";

export function getFamilyCode(): string {
  try {
    return window.localStorage.getItem(CODE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setFamilyCode(code: string) {
  try {
    if (code) window.localStorage.setItem(CODE_KEY, code);
    else window.localStorage.removeItem(CODE_KEY);
  } catch {
    /* blocked storage */
  }
}

export async function lumiServerStatus(): Promise<{ ready: boolean; familyCode: boolean }> {
  try {
    const r = await fetch("/api/lumi", { cache: "no-store" });
    return r.ok ? await r.json() : { ready: false, familyCode: false };
  } catch {
    return { ready: false, familyCode: false };
  }
}

const today = () => new Date().toISOString().slice(0, 10);
const countKey = (childId: string) => `lq:lumi-count:${childId}:${today()}`;

function usedToday(childId: string): number {
  try {
    return Number(window.localStorage.getItem(countKey(childId)) ?? 0);
  } catch {
    return 0;
  }
}

function bumpUsed(childId: string) {
  try {
    window.localStorage.setItem(countKey(childId), String(usedToday(childId) + 1));
  } catch {
    /* blocked storage */
  }
}

export type LumiAnswer = { text: string; category: ScreenCategory; flagged: boolean };

/** Lumi for the active child: their parent's settings, the daily limit, and logging. */
export function useLumi() {
  const { activeChild, store } = useAppState();
  const childId = activeChild?.id ?? null;
  const [settings, setSettings] = useState<LumiSettings>(DEFAULT_LUMI_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let live = true;
    if (!childId) return;
    store
      .getLumiSettings(childId)
      .then((s) => live && setSettings(s))
      .catch(() => live && setSettings(DEFAULT_LUMI_SETTINGS))
      .finally(() => live && setLoaded(true));
    return () => {
      live = false;
    };
  }, [childId, store]);

  const ask = useCallback(
    async (opts: { mode: LumiMode; turns: LumiTurn[]; coach?: CoachContext; pearlSlug?: string; onText?: (soFar: string) => void }): Promise<LumiAnswer> => {
      if (!activeChild || !childId) return { text: CANNED.off, category: "ok", flagged: false };
      const allowed = settings.enabled && (opts.mode === "curious" ? settings.curious : settings.coach);
      if (!allowed) return { text: CANNED.off, category: "ok", flagged: false };
      if (usedToday(childId) >= settings.dailyLimit) return { text: CANNED.limit, category: "ok", flagged: false };

      const headers: Record<string, string> = { "content-type": "application/json" };
      const code = getFamilyCode();
      if (code) headers["x-lumi-code"] = code;
      if (isSupabaseConfigured) {
        const { data } = await getSupabase().auth.getSession();
        if (data.session) headers.authorization = `Bearer ${data.session.access_token}`;
      }

      let text = "";
      let category: ScreenCategory = "ok";
      let flagged = false;
      let reason: string | undefined;
      try {
        const res = await fetch("/api/lumi", {
          method: "POST",
          headers,
          body: JSON.stringify({ mode: opts.mode, age: activeChild.age, grade: activeChild.grade_level, turns: opts.turns, coach: opts.coach }),
        });
        if (!res.ok || !res.body) {
          text = res.status === 401 ? "A grown-up needs to set me up first in Mission Control." : CANNED.unavailable;
        } else {
          bumpUsed(childId);
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buf = "";
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            let nl: number;
            while ((nl = buf.indexOf("\n")) >= 0) {
              const line = buf.slice(0, nl).trim();
              buf = buf.slice(nl + 1);
              if (!line) continue;
              const e = JSON.parse(line) as { t: string; text?: string; category?: ScreenCategory; flag?: boolean; reason?: string };
              if (e.t === "delta") text += e.text ?? "";
              else if (e.t === "replace") text = e.text ?? "";
              else if (e.t === "done") {
                category = e.category ?? "ok";
                flagged = Boolean(e.flag);
                reason = e.reason;
              }
              opts.onText?.(text);
            }
          }
        }
      } catch {
        text = CANNED.unavailable;
      }

      const question = opts.turns.at(-1)?.text ?? "";
      store.logLumi(childId, { mode: opts.mode, pearl_slug: opts.pearlSlug ?? null, question, answer: text, category, flagged, reason }).catch(() => {});
      return { text, category, flagged };
    },
    [activeChild, childId, settings, store],
  );

  return {
    loaded,
    settings,
    canAsk: settings.enabled && settings.curious,
    canCoach: settings.enabled && settings.coach,
    ask,
  };
}

/** Reads text aloud with the device's voice, if it has one. */
export function speak(text: string) {
  try {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.95;
    u.pitch = 1.1;
    window.speechSynthesis.speak(u);
  } catch {
    /* no voice available */
  }
}

export function stopSpeaking() {
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* ignore */
  }
}
