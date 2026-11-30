import type { SubjectSlug } from "@/lib/curriculum/types";

export type GradeCode = "pre_k" | "k" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8";

export const GRADE_LEVELS: { code: GradeCode; label: string }[] = [
  { code: "pre_k", label: "Pre-K Explorer" },
  { code: "k", label: "Kindergarten" },
  { code: "1", label: "Grade 1" },
  { code: "2", label: "Grade 2" },
  { code: "3", label: "Grade 3" },
  { code: "4", label: "Grade 4" },
  { code: "5", label: "Grade 5" },
  { code: "6", label: "Grade 6" },
  { code: "7", label: "Grade 7" },
  { code: "8", label: "Grade 8" },
];

export function gradeLabel(code: string): string {
  return GRADE_LEVELS.find((g) => g.code === code)?.label ?? `Grade ${code}`;
}

export type AvatarConfig = {
  emoji?: string;
  color?: AvatarColor;
};

export type AvatarColor = "amber" | "coral" | "teal" | "violet" | "sky" | "lime";

export type Child = {
  id: string;
  name: string;
  age: number;
  grade_level: GradeCode;
  avatar_config: AvatarConfig;
  xp_points: number;
};

export type ChildInput = Pick<Child, "name" | "age" | "grade_level" | "avatar_config"> & { id?: string };

export type { SubjectSlug };

export type Subject = {
  slug: SubjectSlug;
  title: string;
  island: string;
  color: AvatarColor;
  blurb: string;
};

export const SUBJECTS: Subject[] = [
  { slug: "math", title: "Math & Logic", island: "Number Peaks", color: "amber", blurb: "Puzzles, patterns and proofs" },
  { slug: "ela", title: "ELA & Rhetoric", island: "Story Reef", color: "coral", blurb: "Words, roots and stories" },
  { slug: "science", title: "Science & Engineering", island: "Inventor's Isle", color: "teal", blurb: "Build, test, discover" },
  { slug: "humanities", title: "Global Humanities", island: "Atlas Archipelago", color: "violet", blurb: "Maps, people and ideas" },
  { slug: "digital", title: "Digital Making", island: "Circuit Cove", color: "sky", blurb: "Code, circuits and 3D printing" },
];
