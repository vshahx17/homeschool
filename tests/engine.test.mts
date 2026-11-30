import assert from "node:assert/strict";
import { test } from "node:test";
import { loadContent, buildSql } from "../scripts/seed-curriculum.mts";
import { validateCurriculum } from "../src/lib/curriculum/validate.ts";
import {
  applyPlacement, computePlacement, emptyLearningState, planDay, recordPearlResult, recordSessionMood,
  reinforcementInterval, setOverride, updatePacing, type LearningState,
} from "../src/lib/learning/engine.ts";

const { subjects, diagnostic } = loadContent();
const monday = new Date(2026, 10, 30); // Mon 30 Nov 2026
const thursday = new Date(2026, 11, 3);
const saturday = new Date(2026, 11, 5);

test("curriculum JSON is valid", () => {
  assert.deepEqual(validateCurriculum(subjects, diagnostic), []);
  assert.equal(subjects.length, 5);
  const { sql, counts } = buildSql(subjects);
  assert.ok(counts.pearls >= 60 && sql.includes("on conflict (slug)"));
});

test("pacing mirrors the SQL rules", () => {
  let p = updatePacing(undefined, 95, null);
  p = updatePacing(p, 92, null);
  assert.equal(p.mode, "steady");
  p = updatePacing(p, 100, null);
  assert.equal(p.mode, "accelerate");
  assert.equal(p.difficulty_target, 3.5);
  p = updatePacing(p, null, 1); // one very sad smiley
  assert.equal(p.mode, "consolidate");
  assert.equal(p.difficulty_target, 3);
  let q = updatePacing(undefined, 50, null);
  q = updatePacing(q, null, 2);
  assert.equal(q.mode, "consolidate");
  assert.equal(reinforcementInterval(0, "steady"), 3);
  assert.equal(reinforcementInterval(1, "accelerate"), 15);
  assert.equal(reinforcementInterval(4, "consolidate"), 72);
});

test("missed pearl returns in 7 days; mastered pearl gets reinforcement", () => {
  let s = recordPearlResult(emptyLearningState(), { slug: "math-1-1-base-ten-bundling", subject: "math", score: 60, at: monday });
  assert.equal(s.reviews[0].kind, "remediation");
  assert.equal(s.reviews[0].due_date, "2026-12-07");
  s = recordPearlResult(s, { slug: "math-1-1-base-ten-bundling", subject: "math", score: 100, mood: 5, at: monday });
  assert.equal(s.reviews.length, 1);
  assert.equal(s.reviews[0].kind, "reinforcement");
  assert.equal(s.reviews[0].due_date, "2026-12-03");
});

test("a fresh Monday plan is ~75 minutes with math and ELA and a smiley check-in", () => {
  const plan = planDay(subjects, emptyLearningState(), monday);
  assert.equal(plan.rotating, "ela");
  assert.ok(plan.minutes >= 60 && plan.minutes <= 85, `minutes ${plan.minutes}`);
  const items = plan.blocks.flatMap((b) => b.items);
  assert.ok(items.some((i) => i.kind === "pearl" && i.slug === "math-1-1-base-ten-bundling"));
  assert.ok(items.some((i) => i.kind === "pearl" && i.subject === "ela"));
  assert.equal(items.at(-1)?.kind, "checkin");
  // Never jumps ahead to a later chapter on day one.
  assert.ok(!items.some((i) => i.kind === "pearl" && i.slug.startsWith("math-3")));
});

test("accelerating turns easy pearls into quick checks and adds a stretch pearl", () => {
  let s: LearningState = applyPlacement(emptyLearningState(), computePlacement(diagnostic, Object.fromEntries(diagnostic.days.flatMap((d) => d.items.map((i) => [i.key, 2]))), ["mystery"]));
  assert.equal(s.placement?.tier, "tier_3_gifted");
  s = setOverride(s, "math", "accelerate");
  s.pacing.math!.difficulty_target = 4;
  const items = planDay(subjects, s, monday).blocks.find((b) => b.subject === "math")!.items;
  assert.ok(items.some((i) => i.kind === "pearl" && i.variant === "quick_check"), JSON.stringify(items));
});

test("a sad session slows every subject down", () => {
  let s = emptyLearningState();
  s = recordPearlResult(s, { slug: "math-1-1-base-ten-bundling", subject: "math", score: 80, at: monday });
  s = recordPearlResult(s, { slug: "ela-1-1-parts-of-speech", subject: "ela", score: 80, at: monday });
  s = recordSessionMood(s, 1, ["math", "ela"]);
  assert.equal(s.pacing.math!.mode, "consolidate");
  assert.equal(s.pacing.ela!.mode, "consolidate");
  const math = planDay(subjects, s, new Date(2026, 11, 1)).blocks.find((b) => b.subject === "math")!.items;
  assert.equal(math.filter((i) => i.kind === "pearl").length, 1, "consolidate: one new pearl only");
});

test("due reinforcement appears as a warm-up; weekend is optional", () => {
  const s = recordPearlResult(emptyLearningState(), { slug: "math-1-1-base-ten-bundling", subject: "math", score: 100, at: monday });
  const wed = planDay(subjects, s, thursday);
  assert.ok(wed.blocks[0].items.some((i) => i.kind === "review" && i.reviewKind === "reinforcement" && i.slug === "math-1-1-base-ten-bundling"));
  assert.equal(planDay(subjects, s, saturday).weekend, true);
});

test("placement: weak persistence lowers the starting level", () => {
  const scores = Object.fromEntries(diagnostic.days.flatMap((d) => d.items.map((i) => [i.key, d.day === 4 ? 0 : 2])));
  const p = computePlacement(diagnostic, scores, []);
  assert.equal(p.executive_low, true);
  assert.equal(p.subjects.math.tier, "tier_3_gifted");
  assert.equal(p.subjects.math.difficulty_target, 3);
});
