"use client";

import { Card, PageTitle, SprintTag } from "@/components/parent/Card";
import { useAppState } from "@/lib/app-state";
import { routineFor } from "@/lib/curriculum-outline";
import { SUBJECTS } from "@/lib/types";

export default function Today() {
  const { activeChild } = useAppState();
  const today = new Date();
  const routine = routineFor(today);
  const total = routine.blocks.reduce((n, b) => n + b.minutes, 0);
  const dateLabel = today.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  return (
    <>
      <PageTitle title={`Today${activeChild ? ` for ${activeChild.name}` : ""}`} subtitle={dateLabel} />
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <Card title={routine.weekend ? "Weekend plan" : "Today's queue"} aside={<span className="text-sm font-medium text-ink-soft">{total} min</span>}>
          <ol className="divide-y divide-line">
            {routine.blocks.map((b, i) => (
              <li key={b.label} className="flex gap-4 py-3.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-paper text-sm font-semibold text-ink-soft ring-1 ring-line">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className="font-medium">{b.label}</p>
                    <p className="text-sm text-ink-soft">{b.minutes} min</p>
                  </div>
                  <p className="text-sm text-ink-soft">
                    <span className="font-medium text-ink/70">{b.mode}.</span> {b.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-ink-soft">Specific Pearls fill these slots once the curriculum is loaded.</p>
        </Card>

        <div className="space-y-5">
          <Card title="5-minute reviews due" aside={<SprintTag sprint={4} />}>
            <p className="text-sm text-ink-soft">
              Any Pearl under 75% or OSCE under 4/6 comes back here 7 days later as a 5-minute warm-up, and mastered Pearls resurface now and then for reinforcement. Nothing is due yet.
            </p>
          </Card>
          <Card title="Adaptive pacing" aside={<SprintTag sprint={3} />}>
            <ul className="space-y-1.5 text-sm">
              {SUBJECTS.map((s) => (
                <li key={s.slug} className="flex items-center justify-between">
                  <span>{s.title}</span>
                  <span className="rounded-full bg-paper px-2 py-0.5 text-xs text-ink-soft ring-1 ring-line">Steady</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-ink-soft">
              3 strong, happy results in a row speeds a subject up. 2 struggles or a sad smiley slows it down. Mastered ideas come back at 3, 10, 30, 60 and 120 days.
            </p>
          </Card>
          <Card title="This week" aside={<SprintTag sprint={2} />}>
            <ul className="space-y-1.5 text-sm text-ink-soft">
              <li>Mon / Wed: ELA & Etymology</li>
              <li>Tue / Thu: Science / Coding</li>
              <li>Fri: Global History & Maps</li>
              <li>Wed / Fri: Junior OSCE station</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
