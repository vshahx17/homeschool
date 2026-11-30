import diagnosticJson from "@/content/curriculum/diagnostic.json";
import digital from "@/content/curriculum/grade-2/digital.json";
import ela from "@/content/curriculum/grade-2/ela.json";
import humanities from "@/content/curriculum/grade-2/humanities.json";
import math from "@/content/curriculum/grade-2/math.json";
import science from "@/content/curriculum/grade-2/science.json";
import type { Chapter, Diagnostic, OsceStation, Pearl, SubjectCurriculum, SubjectSlug } from "./types";

export * from "./types";

/** Bundled curriculum, by grade. Grade 2 (advanced 2–3 scope) is the first full year. */
const BY_GRADE: Record<string, SubjectCurriculum[]> = {
  "2": [math, ela, science, humanities, digital] as SubjectCurriculum[],
};

export const DIAGNOSTIC = diagnosticJson as Diagnostic;

/** Grades that have their own content. Others borrow the closest one until theirs is written. */
export const CONTENT_GRADES = Object.keys(BY_GRADE);

const ORDER = ["pre_k", "k", "1", "2", "3", "4", "5", "6", "7", "8"];

export function contentGradeFor(grade: string): string {
  if (BY_GRADE[grade]) return grade;
  const i = ORDER.indexOf(grade);
  return [...CONTENT_GRADES].sort((a, b) => Math.abs(ORDER.indexOf(a) - i) - Math.abs(ORDER.indexOf(b) - i))[0];
}

export function curriculumFor(grade: string): SubjectCurriculum[] {
  return BY_GRADE[contentGradeFor(grade)];
}

export function subjectFor(grade: string, slug: SubjectSlug): SubjectCurriculum {
  return curriculumFor(grade).find((s) => s.subject === slug)!;
}

export type PearlRef = { pearl: Pearl; chapter: Chapter; chapterIndex: number; pearlIndex: number; subject: SubjectSlug };
export type OsceRef = { osce: OsceStation; chapter: Chapter; chapterIndex: number; subject: SubjectSlug; alternate: boolean };

const pearlIndexCache = new Map<string, Map<string, PearlRef>>();

/** Every pearl for a grade, keyed by slug. */
export function pearlIndex(grade: string): Map<string, PearlRef> {
  const g = contentGradeFor(grade);
  let idx = pearlIndexCache.get(g);
  if (!idx) {
    idx = new Map();
    for (const s of BY_GRADE[g]) {
      s.chapters.forEach((chapter, chapterIndex) =>
        chapter.pearls.forEach((pearl, pearlIndex) => idx!.set(pearl.slug, { pearl, chapter, chapterIndex, pearlIndex, subject: s.subject })),
      );
    }
    pearlIndexCache.set(g, idx);
  }
  return idx;
}

export function osceIndex(grade: string): Map<string, OsceRef> {
  const idx = new Map<string, OsceRef>();
  for (const s of curriculumFor(grade)) {
    s.chapters.forEach((chapter, chapterIndex) =>
      chapter.osce_stations.forEach((osce, i) => idx.set(osce.slug, { osce, chapter, chapterIndex, subject: s.subject, alternate: i > 0 })),
    );
  }
  return idx;
}

export function curriculumStats(grade: string) {
  const subjects = curriculumFor(grade);
  const chapters = subjects.flatMap((s) => s.chapters);
  const pearls = chapters.flatMap((c) => c.pearls);
  return {
    subjects: subjects.length,
    chapters: chapters.length,
    pearls: pearls.length,
    stretch: pearls.filter((p) => !p.is_core).length,
    osce: chapters.reduce((n, c) => n + c.osce_stations.length, 0),
    hours: Math.round(pearls.reduce((n, p) => n + p.minutes, 0) / 60),
  };
}
