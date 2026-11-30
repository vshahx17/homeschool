"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAppState } from "@/lib/app-state";
import { curriculumFor, type SubjectSlug } from "@/lib/curriculum";
import type { DiagnosticSubmission } from "@/lib/data";
import { emptyLearningState, withGradeEntries, type LearningState, type Mood, type PacingMode } from "./engine";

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

  const grade = activeChild?.grade_level ?? "2";
  const subjects = curriculumFor(grade);
  // The child's grade decides where each subject starts unless the parent moved it.
  const placed = useMemo(() => withGradeEntries(state, subjects, grade), [state, subjects, grade]);

  // Once a subject has started, its entry is saved, so moving up a grade later
  // doesn't jump him ahead: he just keeps going along the path.
  const pinEntry = async (id: string, subject: SubjectSlug) => {
    if (!state.entry?.[subject] && placed.entry[subject]) await store.setEntry(id, subject, placed.entry[subject]!);
  };

  return {
    child: activeChild,
    grade,
    subjects,
    state: placed,
    loading,
    error,
    recordPearl: (input: { slug: string; subject: SubjectSlug; score: number; mood?: Mood | null; isReview?: boolean }) =>
      run(async (id) => {
        await pinEntry(id, input.subject);
        return store.recordPearlResult(id, input);
      }),
    recordOsce: (input: { slug: string; subject: SubjectSlug; scores: { concept: number; transfer: number; articulation: number }; mood?: Mood | null; notes?: string }) =>
      run(async (id) => {
        await pinEntry(id, input.subject);
        return store.recordOsceResult(id, input);
      }),
    setEntry: (subject: SubjectSlug, chapterSlug: string | null) => run((id) => store.setEntry(id, subject, chapterSlug)),
    setOverride: (subject: SubjectSlug, mode: PacingMode | null) => run((id) => store.setPacingOverride(id, subject, mode)),
    completeDiagnostic: (input: DiagnosticSubmission) => run((id) => store.completeDiagnostic(id, input)),
  };
}
