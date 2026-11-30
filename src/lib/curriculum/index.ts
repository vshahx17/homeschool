import diagnosticJson from "@/content/curriculum/diagnostic.json";
import g2digital from "@/content/curriculum/grade-2/digital.json";
import g2ela from "@/content/curriculum/grade-2/ela.json";
import g2humanities from "@/content/curriculum/grade-2/humanities.json";
import g2math from "@/content/curriculum/grade-2/math.json";
import g2science from "@/content/curriculum/grade-2/science.json";
import g3digital from "@/content/curriculum/grade-3/digital.json";
import g3ela from "@/content/curriculum/grade-3/ela.json";
import g3humanities from "@/content/curriculum/grade-3/humanities.json";
import g3math from "@/content/curriculum/grade-3/math.json";
import g3science from "@/content/curriculum/grade-3/science.json";
import g4digital from "@/content/curriculum/grade-4/digital.json";
import g4ela from "@/content/curriculum/grade-4/ela.json";
import g4humanities from "@/content/curriculum/grade-4/humanities.json";
import g4math from "@/content/curriculum/grade-4/math.json";
import g4science from "@/content/curriculum/grade-4/science.json";
import type { Chapter, Diagnostic, OsceStation, Pearl, SubjectCurriculum, SubjectSlug } from "./types";
import { SUBJECT_SLUGS } from "./types";

export * from "./types";

/** Curriculum files, by grade. Each grade is one school year (advanced scope: grade 2 covers 2–3, and so on). */
export const BY_GRADE: Record<string, SubjectCurriculum[]> = {
  "2": [g2math, g2ela, g2science, g2humanities, g2digital] as SubjectCurriculum[],
  "3": [g3math, g3ela, g3science, g3humanities, g3digital] as SubjectCurriculum[],
  "4": [g4math, g4ela, g4science, g4humanities, g4digital] as SubjectCurriculum[],
};

export const DIAGNOSTIC = diagnosticJson as Diagnostic;

/** Grades that have content, in order. */
export const CONTENT_GRADES = Object.keys(BY_GRADE);

const ORDER = ["pre_k", "k", "1", "2", "3", "4", "5", "6", "7", "8"];

/**
 * One continuous path per subject: Grade 2's chapters, then Grade 3's, then Grade 4's.
 * The child's grade only decides where they enter (see engine `gradeEntrySlug`);
 * after that they keep going, across grade lines, at their own pace.
 */
const CONTINUUM: SubjectCurriculum[] = SUBJECT_SLUGS.map((slug) => {
  const parts = [...CONTENT_GRADES]
    .sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))
    .map((g) => ({ g, s: BY_GRADE[g].find((x) => x.subject === slug)! }))
    .filter((x) => x.s);
  const first = parts[0].s;
  return {
    ...first,
    grade_level: parts.map((p) => p.g).join("–"),
    chapters: parts.flatMap(({ g, s }) => s.chapters.map((c) => ({ ...c, grade: g }) as Chapter)),
  };
});

export function contentGradeFor(grade: string): string {
  if (BY_GRADE[grade]) return grade;
  const i = ORDER.indexOf(grade);
  return [...CONTENT_GRADES].sort((a, b) => Math.abs(ORDER.indexOf(a) - i) - Math.abs(ORDER.indexOf(b) - i))[0];
}

/** Every subject's full continuum. `grade` is accepted for future per-grade tracks; the path is shared. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function curriculumFor(_grade?: string): SubjectCurriculum[] {
  return CONTINUUM;
}

export function subjectFor(slug: SubjectSlug): SubjectCurriculum {
  return CONTINUUM.find((s) => s.subject === slug)!;
}

export type PearlRef = { pearl: Pearl; chapter: Chapter; chapterIndex: number; pearlIndex: number; subject: SubjectSlug };
export type OsceRef = { osce: OsceStation; chapter: Chapter; chapterIndex: number; subject: SubjectSlug; alternate: boolean };

let pearlIdx: Map<string, PearlRef> | null = null;
let osceIdx: Map<string, OsceRef> | null = null;

/** Every pearl on the continuum, keyed by slug. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function pearlIndex(_grade?: string): Map<string, PearlRef> {
  if (!pearlIdx) {
    pearlIdx = new Map();
    for (const s of CONTINUUM)
      s.chapters.forEach((chapter, chapterIndex) =>
        chapter.pearls.forEach((pearl, i) => pearlIdx!.set(pearl.slug, { pearl, chapter, chapterIndex, pearlIndex: i, subject: s.subject })),
      );
  }
  return pearlIdx;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function osceIndex(_grade?: string): Map<string, OsceRef> {
  if (!osceIdx) {
    osceIdx = new Map();
    for (const s of CONTINUUM)
      s.chapters.forEach((chapter, chapterIndex) =>
        chapter.osce_stations.forEach((osce, i) => osceIdx!.set(osce.slug, { osce, chapter, chapterIndex, subject: s.subject, alternate: i > 0 })),
      );
  }
  return osceIdx;
}

/** Totals for one grade, or for the whole continuum when no grade is given. */
export function curriculumStats(grade?: string) {
  const chapters = CONTINUUM.flatMap((s) => s.chapters).filter((c) => !grade || c.grade === grade);
  const pearls = chapters.flatMap((c) => c.pearls);
  return {
    subjects: CONTINUUM.length,
    grades: grade ? 1 : CONTENT_GRADES.length,
    chapters: chapters.length,
    pearls: pearls.length,
    stretch: pearls.filter((p) => !p.is_core).length,
    osce: chapters.reduce((n, c) => n + c.osce_stations.length, 0),
    hours: Math.round(pearls.reduce((n, p) => n + p.minutes, 0) / 60),
  };
}
