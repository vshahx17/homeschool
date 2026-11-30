import type { AvItem, Diagnostic, SubjectCurriculum } from "./types.ts";
import { SUBJECT_SLUGS } from "./types.ts";

/**
 * Structural checks the TypeScript types can't express: unique slugs, answers in
 * range, prerequisites that exist, a 3 × 0–2 rubric on every OSCE station.
 * Returns a list of problems (empty = valid). Used by the seeder and the test.
 */
export function validateCurriculum(subjects: SubjectCurriculum[], diagnostic?: Diagnostic): string[] {
  const errors: string[] = [];
  const slugs = new Set<string>();
  const pearlSlugs = new Set<string>();
  const claim = (slug: string, where: string) => {
    if (!/^[a-z0-9-]+$/.test(slug)) errors.push(`${where}: slug "${slug}" must be lowercase letters, digits and dashes`);
    if (slugs.has(slug)) errors.push(`${where}: duplicate slug "${slug}"`);
    slugs.add(slug);
  };

  for (const s of subjects) pearlSlugsOf(s).forEach((p) => pearlSlugs.add(p));

  for (const s of subjects) {
    if (!SUBJECT_SLUGS.includes(s.subject)) errors.push(`unknown subject "${s.subject}"`);
    if (!s.chapters.length) errors.push(`${s.subject}: no chapters`);
    for (const ch of s.chapters) {
      const at = `${ch.slug}`;
      claim(ch.slug, at);
      if (!ch.slug.startsWith(`${s.subject}-`)) errors.push(`${at}: chapter slug should start with "${s.subject}-"`);
      if (![1, 2, 3, 4].includes(ch.quarter)) errors.push(`${at}: quarter must be 1–4`);
      if (!ch.pearls.length) errors.push(`${at}: no pearls`);
      if (!ch.pearls.some((p) => p.is_core)) errors.push(`${at}: needs at least one core pearl`);
      if (!ch.osce_stations?.length) errors.push(`${at}: needs at least one OSCE station`);
      const families = new Set((ch.standards ?? []).map((st) => frameworkFamily(st.framework)));
      if ((ch.standards ?? []).length < 4 || families.size < 3)
        errors.push(`${at}: map at least 4 standards from 3 framework families (has ${(ch.standards ?? []).length} from ${families.size})`);
      if (![...families].some((f) => INTERNATIONAL.includes(f)))
        errors.push(`${at}: map at least one international framework (Cambridge, Singapore or IB)`);
      for (const p of ch.pearls) {
        const pat = `${p.slug}`;
        claim(p.slug, pat);
        if (p.difficulty < 1 || p.difficulty > 5) errors.push(`${pat}: difficulty must be 1–5`);
        if (p.minutes < 1 || p.minutes > 60) errors.push(`${pat}: minutes must be 1–60`);
        if (p.check.pass_percent !== 75) errors.push(`${pat}: pass_percent should be 75 (the review rule)`);
        const outline = p.depth === "outline";
        if (p.check.items.length < (outline ? 1 : 3)) errors.push(`${pat}: AV check needs at least ${outline ? 1 : 3} items`);
        if (!outline && !p.review.items.length) errors.push(`${pat}: review needs at least 1 item`);
        if (p.coach) {
          // Lumi speaks these to the child, so they must be kid-facing, short, and hands-on.
          if (p.coach.length < 3 || p.coach.length > 8) errors.push(`${pat}: coach needs 3 to 8 steps`);
          if (!p.coach.some((k) => k.kind === "do" || k.kind === "ask")) errors.push(`${pat}: coach needs a "do" or "ask" step`);
          for (const k of p.coach) {
            if (k.text.length > 320) errors.push(`${pat}: coach step is too long for a child: "${k.text.slice(0, 40)}…"`);
            if (/\b(your child|the child|your son|your daughter|the learner)\b/i.test(k.text)) errors.push(`${pat}: coach steps talk to the child, not about them: "${k.text.slice(0, 50)}…"`);
          }
        }
        if (!p.spark.hook || !p.spark.concept || !p.spark.narration) errors.push(`${pat}: spark needs hook, concept and narration`);
        for (const pre of p.prerequisites) {
          if (pre === p.slug) errors.push(`${pat}: lists itself as a prerequisite`);
          else if (!pearlSlugs.has(pre)) errors.push(`${pat}: unknown prerequisite "${pre}"`);
        }
        [...p.check.items, ...p.review.items].forEach((item, i) => checkItem(item, `${pat} item ${i + 1}`, errors));
      }
      for (const o of ch.osce_stations ?? []) {
        const oat = `${o.slug}`;
        claim(o.slug, oat);
        const keys = o.rubric.map((r) => r.key).sort().join(",");
        if (keys !== "articulation,concept,transfer") errors.push(`${oat}: rubric must have concept, transfer and articulation`);
        for (const r of o.rubric) {
          if (r.max !== 2) errors.push(`${oat}: rubric "${r.key}" max must be 2`);
          if (!r.levels?.["0"] || !r.levels?.["1"] || !r.levels?.["2"]) errors.push(`${oat}: rubric "${r.key}" needs 0, 1 and 2 descriptors`);
          const extra = Object.keys(r).filter((k) => !["key", "label", "prompt", "max", "levels"].includes(k));
          if (extra.length) errors.push(`${oat}: rubric "${r.key}" has unexpected fields ${extra.join(", ")}`);
        }
        if (!o.materials.length) errors.push(`${oat}: list the materials`);
        if (!o.twist_question) errors.push(`${oat}: needs a twist question`);
      }
    }
  }
  // Prerequisites must not form a cycle.
  const cycle = findCycle(subjects);
  if (cycle) errors.push(`prerequisite cycle: ${cycle.join(" → ")}`);

  if (diagnostic) {
    const keys = new Set<string>();
    if (diagnostic.days.map((d) => d.day).join(",") !== "1,2,3,4") errors.push("diagnostic: needs days 1–4 in order");
    for (const d of diagnostic.days) {
      for (const item of d.items) {
        if (keys.has(item.key)) errors.push(`diagnostic: duplicate item key "${item.key}"`);
        keys.add(item.key);
        if (!item.unscored && (!item.scoring["0"] || !item.scoring["1"] || !item.scoring["2"])) errors.push(`diagnostic ${item.key}: needs 0/1/2 scoring`);
      }
    }
    const t = diagnostic.placement.thresholds;
    if (!(t.tier_2_accelerated < t.tier_3_gifted)) errors.push("diagnostic: tier thresholds out of order");
    for (const slug of SUBJECT_SLUGS) {
      const w = diagnostic.placement.subject_domains[slug];
      if (!w || !Object.keys(w).length) errors.push(`diagnostic: no domain weights for ${slug}`);
    }
    if (diagnostic.placement.tracks.length !== 3) errors.push("diagnostic: needs three placement tracks");
  }
  return errors;
}

/** "Cambridge Primary Science" and "Cambridge" count as one family; an "(approach)" note is grouped on its own. */
const INTERNATIONAL = ["cambridge", "singapore", "ib"];

export function frameworkFamily(framework: string) {
  const f = framework.trim();
  if (/\(approach\)$/.test(f)) return "approach";
  if (/^cross-curricular$/i.test(f)) return "cross";
  return f.split(/[\s:]/)[0].toLowerCase();
}

function pearlSlugsOf(s: SubjectCurriculum) {
  return s.chapters.flatMap((c) => c.pearls.map((p) => p.slug));
}

function checkItem(item: AvItem, at: string, errors: string[]) {
  if (!item.prompt) errors.push(`${at}: missing prompt`);
  switch (item.kind) {
    case "choice":
      if (item.choices.length < 2) errors.push(`${at}: needs at least 2 choices`);
      if (!Number.isInteger(item.answer) || item.answer < 0 || item.answer >= item.choices.length) errors.push(`${at}: answer index out of range`);
      if (new Set(item.choices).size !== item.choices.length) errors.push(`${at}: duplicate choices`);
      break;
    case "number":
    case "balance":
      if (typeof item.answer !== "number" || Number.isNaN(item.answer)) errors.push(`${at}: answer must be a number`);
      break;
    case "order":
      if (item.items.length < 2) errors.push(`${at}: needs at least 2 items to order`);
      break;
    case "sort":
      if (item.buckets.length < 2) errors.push(`${at}: needs at least 2 buckets`);
      if (item.buckets.some((b) => !b.items.length)) errors.push(`${at}: every bucket needs an item`);
      break;
    case "voice":
      if (!item.look_for.length) errors.push(`${at}: voice items need look_for points`);
      break;
    default:
      errors.push(`${at}: unknown item kind "${(item as { kind: string }).kind}"`);
  }
}

function findCycle(subjects: SubjectCurriculum[]): string[] | null {
  const edges = new Map<string, string[]>();
  for (const s of subjects) for (const c of s.chapters) for (const p of c.pearls) edges.set(p.slug, p.prerequisites);
  const state = new Map<string, 1 | 2>();
  const stack: string[] = [];
  const visit = (n: string): string[] | null => {
    if (state.get(n) === 2) return null;
    if (state.get(n) === 1) return [...stack.slice(stack.indexOf(n)), n];
    state.set(n, 1);
    stack.push(n);
    for (const m of edges.get(n) ?? []) {
      const c = visit(m);
      if (c) return c;
    }
    stack.pop();
    state.set(n, 2);
    return null;
  };
  for (const n of edges.keys()) {
    const c = visit(n);
    if (c) return c;
  }
  return null;
}
