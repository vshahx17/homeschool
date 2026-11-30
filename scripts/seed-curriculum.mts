/**
 * Luminary Quest curriculum seeder.
 *
 *   npm run seed:check   validate every JSON file in src/content/curriculum
 *   npm run seed:sql     validate, then write supabase/seed.sql (idempotent upsert)
 *
 * Load the SQL with any of:
 *   supabase db reset                      (local: runs migrations, then seed.sql)
 *   psql "$SUPABASE_DB_URL" -f supabase/seed.sql
 *   paste supabase/seed.sql into the Supabase SQL editor
 *
 * Re-running is safe. Rows are matched by slug, so a child's attempts and progress
 * survive content edits. Pearls removed from the JSON are left in place (never
 * deleted, so history is kept) but moved to the end of their chapter.
 *
 * Runs on plain Node 22+ (built-in TypeScript type stripping), no extra packages.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Chapter, Diagnostic, OsceStation, Pearl, SubjectCurriculum } from "../src/lib/curriculum/types.ts";
import { validateCurriculum } from "../src/lib/curriculum/validate.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = join(root, "src/content/curriculum");

export function loadContent() {
  const subjects: SubjectCurriculum[] = [];
  const order = ["pre_k", "k", "1", "2", "3", "4", "5", "6", "7", "8"];
  const grades = readdirSync(contentDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.startsWith("grade-"))
    .sort((a, b) => order.indexOf(a.name.slice(6)) - order.indexOf(b.name.slice(6)));
  for (const grade of grades) {
    for (const f of readdirSync(join(contentDir, grade.name)).filter((n) => n.endsWith(".json")).sort()) {
      subjects.push(JSON.parse(readFileSync(join(contentDir, grade.name, f), "utf8")));
    }
  }
  const diagnostic: Diagnostic = JSON.parse(readFileSync(join(contentDir, "diagnostic.json"), "utf8"));
  return { subjects, diagnostic };
}

// ---------------------------------------------------------------------------
// SQL helpers
// ---------------------------------------------------------------------------

const q = (v: string | null | undefined) => (v == null ? "null" : `'${v.replace(/'/g, "''")}'`);
const json = (v: unknown) => `${q(JSON.stringify(v))}::jsonb`;
const textArr = (v: string[]) => (v.length ? `array[${v.map(q).join(", ")}]::text[]` : "'{}'::text[]");

const ASSESSMENT_FROM_KIND = { choice: "multiple_choice", number: "multiple_choice", order: "drag_drop", sort: "drag_drop", balance: "balance_scale", voice: "voice_response" } as const;

export function conceptMarkdown(p: Pearl) {
  const parts = [`> ${p.spark.hook}`, "", p.spark.concept];
  if (p.spark.cpa) {
    parts.push("", "**Concrete:** " + p.spark.cpa.concrete, "", "**Pictorial:** " + p.spark.cpa.pictorial, "", "**Abstract:** " + p.spark.cpa.abstract);
  }
  return parts.join("\n");
}

function chapterSql(s: SubjectCurriculum, ch: Chapter, order: number) {
  return `insert into public.chapters (slug, subject_id, grade_level, order_index, quarter, title, summary, big_idea, target_standards)
values (${q(ch.slug)}, (select id from public.subjects where slug = ${q(s.subject)}), ${q(s.grade_level)}, ${order}, ${ch.quarter},
        ${q(ch.title)}, ${q(ch.summary)}, ${q(ch.big_idea)}, ${json(ch.standards)})
on conflict (slug) do update set subject_id = excluded.subject_id, grade_level = excluded.grade_level, order_index = excluded.order_index,
  quarter = excluded.quarter, title = excluded.title, summary = excluded.summary, big_idea = excluded.big_idea, target_standards = excluded.target_standards;`;
}

function pearlSql(ch: Chapter, p: Pearl, order: number) {
  // The DB enum describes the dominant interaction; fall back to the first item's kind.
  const type = p.check.type ?? ASSESSMENT_FROM_KIND[p.check.items[0].kind];
  const av = { pass_percent: p.check.pass_percent, items: p.check.items, parent_tip: p.spark.parent_tip, hook: p.spark.hook, cpa: p.spark.cpa ?? null, extension: p.extension ?? null, coach: p.coach ?? null };
  return `insert into public.pearls (slug, chapter_id, order_index, title, concept_markdown, narration_text, assessment_type, av_assessment_json,
  review_variant_json, estimated_minutes, xp_reward, difficulty, is_core, concept_tags, interest_tags, prerequisite_slugs)
values (${q(p.slug)}, (select id from public.chapters where slug = ${q(ch.slug)}), ${order}, ${q(p.title)}, ${q(conceptMarkdown(p))}, ${q(p.spark.narration)},
        '${type}', ${json(av)}, ${json(p.review)}, ${p.minutes}, ${p.xp}, ${p.difficulty}, ${p.is_core}, ${textArr(p.concept_tags)}, ${textArr(p.interest_tags)}, ${textArr(p.prerequisites)})
on conflict (slug) do update set chapter_id = excluded.chapter_id, order_index = excluded.order_index, title = excluded.title,
  concept_markdown = excluded.concept_markdown, narration_text = excluded.narration_text, assessment_type = excluded.assessment_type,
  av_assessment_json = excluded.av_assessment_json, review_variant_json = excluded.review_variant_json, estimated_minutes = excluded.estimated_minutes,
  xp_reward = excluded.xp_reward, difficulty = excluded.difficulty, is_core = excluded.is_core, concept_tags = excluded.concept_tags,
  interest_tags = excluded.interest_tags, prerequisite_slugs = excluded.prerequisite_slugs;`;
}

function osceSql(ch: Chapter, o: OsceStation, order: number) {
  return `insert into public.osce_stations (slug, chapter_id, order_index, title, setup, scenario_prompt, materials_list, twist_question, rubric_criteria_json, extension, estimated_minutes, xp_reward)
values (${q(o.slug)}, (select id from public.chapters where slug = ${q(ch.slug)}), ${order}, ${q(o.title)}, ${q(o.setup)}, ${q(o.scenario_prompt)},
        ${textArr(o.materials)}, ${q(o.twist_question)}, ${json(o.rubric)}, ${q(o.extension ?? null)}, ${o.minutes}, ${o.xp})
on conflict (slug) do update set chapter_id = excluded.chapter_id, order_index = excluded.order_index, title = excluded.title, setup = excluded.setup,
  scenario_prompt = excluded.scenario_prompt, materials_list = excluded.materials_list, twist_question = excluded.twist_question,
  rubric_criteria_json = excluded.rubric_criteria_json, extension = excluded.extension, estimated_minutes = excluded.estimated_minutes, xp_reward = excluded.xp_reward;`;
}

export function buildSql(subjects: SubjectCurriculum[]) {
  const out: string[] = [
    "-- GENERATED by scripts/seed-curriculum.mts from src/content/curriculum. Do not edit by hand.",
    "-- Idempotent: rows are matched by slug. Run after all migrations.",
    "begin;",
    "",
    "-- Park live order positions above every existing one so re-ordered content can't collide on (parent, order_index).",
    "update public.chapters set order_index = order_index + (select coalesce(max(order_index), 0) + 1000 from public.chapters) where order_index < 1000;",
    "update public.pearls set order_index = order_index + (select coalesce(max(order_index), 0) + 1000 from public.pearls) where order_index < 1000;",
    "update public.osce_stations set order_index = order_index + (select coalesce(max(order_index), 0) + 1000 from public.osce_stations) where order_index < 1000;",
    "",
  ];
  let counts = { chapters: 0, pearls: 0, osce: 0 };
  for (const s of subjects) {
    out.push(`-- ===== ${s.title} (grade ${s.grade_level}) =====`);
    s.chapters.forEach((ch, i) => {
      out.push(chapterSql(s, ch, i + 1));
      counts.chapters++;
      ch.pearls.forEach((p, j) => {
        out.push(pearlSql(ch, p, j + 1));
        counts.pearls++;
      });
      ch.osce_stations.forEach((o, j) => {
        out.push(osceSql(ch, o, j + 1));
        counts.osce++;
      });
      out.push("");
    });
  }
  // Content that was renamed or removed: delete it only if no child has used it (deletes cascade to
  // attempts and progress). Used rows stay parked at order_index ≥ 1000; the app plans from the files.
  const list = (xs: string[]) => `array[${xs.map((x) => `'${x}'`).join(",")}]::text[]`;
  const pearlSlugs = subjects.flatMap((s) => s.chapters.flatMap((c) => c.pearls.map((p) => p.slug)));
  const osceSlugs = subjects.flatMap((s) => s.chapters.flatMap((c) => c.osce_stations.map((o) => o.slug)));
  const chapterSlugs = subjects.flatMap((s) => s.chapters.map((c) => c.slug));
  out.push(
    "-- Retire content no longer in the files, unless a child has already used it.",
    `delete from public.pearls p where p.slug is not null and p.slug <> all(${list(pearlSlugs)})`,
    "  and not exists (select 1 from public.pearl_attempts a where a.pearl_id = p.id)",
    "  and not exists (select 1 from public.student_progress sp where sp.pearl_id = p.id);",
    `delete from public.osce_stations o where o.slug is not null and o.slug <> all(${list(osceSlugs)})`,
    "  and not exists (select 1 from public.osce_logs l where l.osce_id = o.id);",
    `delete from public.chapters c where c.slug is not null and c.slug <> all(${list(chapterSlugs)})`,
    "  and not exists (select 1 from public.pearls p where p.chapter_id = c.id)",
    "  and not exists (select 1 from public.osce_stations o where o.chapter_id = c.id);",
    "",
    "-- Resolve prerequisite slugs to ids.",
    "update public.pearls p set prerequisite_pearl_ids = coalesce((",
    "  select array_agg(x.id order by x.slug) from public.pearls x where x.slug = any(p.prerequisite_slugs)), '{}')",
    "where p.prerequisite_slugs <> '{}' or p.prerequisite_pearl_ids <> '{}';",
    "",
    "commit;",
    "",
  );
  counts = { ...counts };
  return { sql: out.join("\n"), counts };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { subjects, diagnostic } = loadContent();
  const errors = validateCurriculum(subjects, diagnostic);
  if (errors.length) {
    console.error(`✗ ${errors.length} problem(s) in the curriculum:\n  - ${errors.join("\n  - ")}`);
    process.exit(1);
  }
  const { sql, counts } = buildSql(subjects);
  const minutes = subjects.flatMap((s) => s.chapters.flatMap((c) => c.pearls)).reduce((n, p) => n + p.minutes, 0);
  console.log(`✓ ${subjects.length} subjects, ${counts.chapters} chapters, ${counts.pearls} pearls (${Math.round(minutes / 60)} h), ${counts.osce} OSCE stations, ${diagnostic.days.reduce((n, d) => n + d.items.length, 0)} diagnostic tasks`);
  if (process.argv.includes("--sql")) {
    const target = join(root, "supabase/seed.sql");
    writeFileSync(target, sql);
    console.log(`✓ wrote ${target.replace(root + "/", "")}`);
  }
}
