import { Card, PageTitle, SprintTag } from "@/components/parent/Card";

const DAYS = [
  { day: 1, title: "Mathematical Reasoning & Spatial Logic", items: ["Mental compensation (48 + 37)", "Balance-scale algebra", "Hidden-cube spatial count"] },
  { day: 2, title: "Language, Comprehension & Verbal Reasoning", items: ["Inferential reading with evidence", "Noun/verb swap, adjective mood shift", "60-second story retell"] },
  { day: 3, title: "Scientific Inquiry & Systems Thinking", items: ["Fair-test variables (sugar dissolving)", "Simple machine cause & effect"] },
  { day: 4, title: "Executive Function & Curiosity Profile", items: ["Frustration tolerance on a starred puzzle", "Interest inventory (top 2–3 topics)"] },
];

export default function Diagnostic() {
  return (
    <>
      <PageTitle title="Entry-Point Diagnostic" subtitle="Four 20-minute “Explorer Challenges”, one per evening. Results set the starting tier." />
      <div className="grid gap-4 md:grid-cols-2">
        {DAYS.map((d) => (
          <Card key={d.day} title={`Day ${d.day}: ${d.title}`}>
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">
              {d.items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      <Card className="mt-5" title="Placement" aside={<SprintTag sprint={2} />}>
        <p className="text-sm text-ink-soft">
          The runner (prompts, 0–2 scoring per item, notes and audio) arrives in Sprint 2 and saves to the
          <code className="mx-1 rounded bg-paper px-1">diagnostic_sessions</code> table, recommending Tier 1 (Solid Grade 2), Tier 2 (Accelerated) or Tier 3 (Gifted / Olympiad).
        </p>
      </Card>
    </>
  );
}
