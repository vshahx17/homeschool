import assert from "node:assert/strict";
import { test } from "node:test";
import { loadContent } from "../scripts/seed-curriculum.mts";
import { buildContinuum } from "../src/lib/curriculum/continuum.ts";
import { answerText, buildLesson, checkAnswer, lessonScore } from "../src/lib/learning/lesson.ts";
import { cleanAnswer, crisisSignal, findPersonalInfo, systemPrompt, toModelMessages, trimHistory, LIMITS } from "../src/lib/lumi/safety.ts";

const subjects = buildContinuum(loadContent().subjects);
const pearls = subjects.flatMap((s) => s.chapters.flatMap((c) => c.pearls));

test("crisis words are caught before anything is sent", () => {
  for (const t of ["I want to die", "sometimes I want to hurt myself", "i wanna kill myself", "someone is hurting me", "he touched me and said don't tell"]) assert.ok(crisisSignal(t), t);
  for (const t of ["how do volcanoes kill dinosaurs?", "why do leaves die in fall?", "my tooth hurts a bit", "I hurt my knee"]) assert.ok(!crisisSignal(t), t);
});

test("personal details are blocked, ordinary numbers are not", () => {
  assert.deepEqual(findPersonalInfo("my email is kid@example.com"), ["email"]);
  assert.ok(findPersonalInfo("call me at 415 555 0134").includes("phone"));
  assert.ok(findPersonalInfo("I live at 42 Maple Street").includes("address"));
  assert.ok(findPersonalInfo("my name is Sam Rivera").includes("full name"));
  assert.ok(findPersonalInfo("look at www.example.com").includes("link"));
  for (const t of ["what is 1,000,000 times 2?", "is 2026 a leap year?", "what's 123 + 456?", "my name is Sam"]) assert.deepEqual(findPersonalInfo(t), [], t);
});

test("history is capped and always starts with the child", () => {
  const long = Array.from({ length: 20 }, (_, i) => ({ role: (i % 2 ? "lumi" : "child") as "child" | "lumi", text: `t${i}` }));
  const t = trimHistory(long);
  assert.ok(t.length <= LIMITS.maxTurns);
  assert.equal(t[0].role, "child");
  assert.equal(toModelMessages(long)[0].role, "user");
});

test("system prompt keeps the guardrails and hides the coach answer from the child", () => {
  const p = systemPrompt({ mode: "coach", age: 7, grade: "2", coach: { pearlTitle: "Fact Families", bigIdea: "Addition undoes subtraction.", question: "14 − 6 = ?", answer: "8" } });
  assert.match(p, /computer helper, not a person/);
  assert.match(p, /Never ask for, repeat or store personal details/);
  assert.match(p, /NEVER say it/);
  assert.match(p, /Do not give the answer/);
  assert.match(p, /grade 2/);
  assert.doesNotMatch(systemPrompt({ mode: "curious", age: 7, grade: "2" }), /coaching the child/);
});

test("answers shown to a child have no links or markdown", () => {
  assert.equal(cleanAnswer("See [this](https://x.y) and **bold** at https://evil.example now"), "See this and bold at  now");
});

test("every Pearl becomes a guided lesson: wonder, idea, practice, teach-back, feelings", () => {
  for (const p of pearls) {
    const steps = buildLesson(p);
    const types = steps.map((s) => s.type);
    assert.equal(types[0], "wonder", p.slug);
    assert.ok(types.includes("learn"), p.slug);
    // Outline Pearls (still to be deepened) can be a single spoken task; full Pearls always have practice.
    if (p.depth !== "outline") assert.ok(types.includes("together"), `${p.slug} has something to try together`);
    assert.equal(types.at(-2), "sayback", p.slug);
    assert.equal(types.at(-1), "feel", p.slug);
    if (p.check.items.filter((i) => i.kind !== "voice").length >= 3) assert.ok(types.includes("watch"), `${p.slug} has a worked example`);
  }
});

test("answer checking and scoring", () => {
  const item = { kind: "number" as const, prompt: "", answer: 1000, explain: "" };
  assert.ok(checkAnswer(item, { kind: "number", value: "1,000" }));
  assert.ok(!checkAnswer(item, { kind: "number", value: "" }));
  const choice = { kind: "choice" as const, prompt: "", choices: ["a", "b"], answer: 1, explain: "" };
  assert.ok(checkAnswer(choice, { kind: "choice", index: 1 }));
  assert.equal(answerText(choice), "b");
  const sort = { kind: "sort" as const, prompt: "", buckets: [{ label: "X", items: ["1"] }, { label: "Y", items: ["2"] }], explain: "" };
  assert.ok(checkAnswer(sort, { kind: "sort", placed: { "1": "X", "2": "Y" } }));
  assert.ok(!checkAnswer(sort, { kind: "sort", placed: { "1": "Y", "2": "X" } }));
  assert.equal(lessonScore([1, 0.5, 0]), 50);
});
