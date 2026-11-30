"use client";

import { useCallback, useEffect, useState } from "react";
import { useAppState } from "@/lib/app-state";
import { curriculumFor, type SubjectSlug } from "@/lib/curriculum";
import type { DiagnosticSubmission } from "@/lib/data";
import { emptyLearningState, type LearningState, type Mood, type PacingMode } from "./engine";

/** The active child's learning state plus the actions that change it. */
export function useLearning() {
  const { activeChild, store } = useAppState();
  const childId = activeChild?.id ?? null;
  const [state, setState] = useState<LearningState>(emptyLearningState);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setLoading(true);
    if (!childId) {
      setState(emptyLearningState());
      setLoading(false);
      return;
    }
    store
      .getLearning(childId)
      .then((s) => live && setState(s))
      .catch((e) => live && setError(String(e?.message ?? e)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [childId, store]);

  const run = useCallback(
    async (fn: (id: string) => Promise<LearningState>) => {
      if (!childId) return;
      try {
        setState(await fn(childId));
        setError(null);
      } catch (e) {
        setError(String((e as Error)?.message ?? e));
        throw e;
      }
    },
    [childId],
  );

  return {
    child: activeChild,
    subjects: curriculumFor(activeChild?.grade_level ?? "2"),
    state,
    loading,
    error,
    recordPearl: (input: { slug: string; subject: SubjectSlug; score: number; mood?: Mood | null; isReview?: boolean }) => run((id) => store.recordPearlResult(id, input)),
    recordOsce: (input: { slug: string; subject: SubjectSlug; scores: { concept: number; transfer: number; articulation: number }; mood?: Mood | null; notes?: string }) =>
      run((id) => store.recordOsceResult(id, input)),
    setOverride: (subject: SubjectSlug, mode: PacingMode | null) => run((id) => store.setPacingOverride(id, subject, mode)),
    completeDiagnostic: (input: DiagnosticSubmission) => run((id) => store.completeDiagnostic(id, input)),
  };
}
