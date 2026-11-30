import type { Chapter, SubjectCurriculum } from "./types.ts";
import { SUBJECT_SLUGS } from "./types.ts";

export const GRADE_ORDER = ["pre_k", "k", "1", "2", "3", "4", "5", "6", "7", "8"];

/**
 * One continuous path per subject: Grade 2's chapters, then Grade 3's, then Grade 4's.
 * The child's grade only decides where they enter (see engine `gradeEntrySlug`);
 * after that they keep going, across grade lines, at their own pace.
 */
export function buildContinuum(files: SubjectCurriculum[]): SubjectCurriculum[] {
  return SUBJECT_SLUGS.flatMap((slug) => {
    const parts = files
      .filter((s) => s.subject === slug)
      .sort((a, b) => GRADE_ORDER.indexOf(a.grade_level) - GRADE_ORDER.indexOf(b.grade_level));
    if (!parts.length) return [];
    return [{
      ...parts[0],
      grade_level: parts.map((p) => p.grade_level).join("–"),
      chapters: parts.flatMap((s) => s.chapters.map((c) => ({ ...c, grade: s.grade_level }) as Chapter)),
    }];
  });
}
