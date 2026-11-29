"use client";

import { useState } from "react";
import { Card, PageTitle, SprintTag } from "@/components/parent/Card";

const CRITERIA = [
  { key: "concept", label: "Conceptual Accuracy", prompt: "Did they use the underlying principle correctly?" },
  { key: "transfer", label: "Real-World Transfer", prompt: "Could they adapt when you introduced the twist?" },
  { key: "articulation", label: "Articulation", prompt: "Could they explain why it worked, in their own words?" },
] as const;

const STATIONS = [
  { title: "The Foster City Café", subject: "Math", materials: "$20 play money, 4-item menu", twist: "What if one item is sold out?" },
  { title: "The Bridge Inspector", subject: "Science", materials: "10 index cards, tape, pennies", twist: "What if the span grows to 8 inches?" },
  { title: "60-Second Town Council Pitch", subject: "ELA / Humanities", materials: "Timer", twist: "The Mayor says it costs too much. Respond." },
];

/** Rubric preview: 3 criteria × 0–2 = 6 points, under 4 queues a 7-day review. */
export default function Osce() {
  const [scores, setScores] = useState<Record<string, number | null>>({ concept: null, transfer: null, articulation: null });
  const total = Object.values(scores).reduce<number>((n, v) => n + (v ?? 0), 0);
  const complete = Object.values(scores).every((v) => v !== null);

  return (
    <>
      <PageTitle title="Junior OSCE stations" subtitle="5-minute roleplay stations, one per chapter, graded on a 6-point rubric." />
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <Card title="Rubric scorer (preview)" aside={<SprintTag sprint={4} />}>
          <div className="space-y-4">
            {CRITERIA.map((c) => (
              <div key={c.key}>
                <p className="font-medium">{c.label}</p>
                <p className="text-sm text-ink-soft">{c.prompt}</p>
                <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-label={c.label}>
                  {[0, 1, 2].map((v) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={scores[c.key] === v}
                      onClick={() => setScores((s) => ({ ...s, [c.key]: v }))}
                      className={`rounded-xl py-3 text-lg font-semibold ring-1 transition ${
                        scores[c.key] === v ? "bg-accent text-white ring-accent" : "bg-white ring-line hover:bg-paper"
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 flex items-center justify-between rounded-xl bg-paper p-4">
            <span className="text-sm text-ink-soft">Total</span>
            <span className="text-2xl font-semibold">{total} / 6</span>
          </div>
          {complete && (
            <p className={`mt-3 text-sm ${total < 4 ? "text-coral-island" : "text-teal-island"}`}>
              {total < 4 ? "Under 4/6: this station would come back as a 5-minute review in 7 days." : "4/6 or more: station passed."}
            </p>
          )}
          <p className="mt-3 text-xs text-ink-soft">Photo and audio capture plus saving to the child&apos;s record arrive in Sprint 4.</p>
        </Card>
        <Card title="Example stations">
          <ul className="space-y-4">
            {STATIONS.map((s) => (
              <li key={s.title}>
                <p className="font-medium">{s.title}</p>
                <p className="text-xs uppercase tracking-wide text-ink-soft">{s.subject}</p>
                <p className="mt-1 text-sm text-ink-soft">Materials: {s.materials}</p>
                <p className="text-sm text-ink-soft">Twist: {s.twist}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
