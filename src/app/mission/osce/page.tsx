"use client";

import { useState } from "react";
import { Card, PageTitle } from "@/components/parent/Card";
import { Chip, LogOsceForm, OsceDetail } from "@/components/parent/ContentDetail";
import { Modal } from "@/components/ui/Modal";
import type { OsceStation, SubjectSlug } from "@/lib/curriculum";
import { currentChapterIndex, OSCE_PASS } from "@/lib/learning/engine";
import { useLearning } from "@/lib/learning/use-learning";
import { SUBJECTS } from "@/lib/types";

/** Every chapter's OSCE station, with what's ready now. Scores 3 × 0–2; under 4/6 queues an alternate in 7 days. */
export default function Osce() {
  const L = useLearning();
  const [open, setOpen] = useState<{ osce: OsceStation; subject: SubjectSlug; chapter: string } | null>(null);
  const best = new Map<string, number>();
  for (const h of L.state.history) if (h.kind === "osce" && h.slug) best.set(h.slug, Math.max(best.get(h.slug) ?? 0, h.score ?? 0));

  return (
    <>
      <PageTitle title="Junior OSCE stations" subtitle="A short role-play at the end of each chapter. He applies the idea to a real scenario, then you throw in a twist. Scored 0–2 on concept, transfer and articulation." />
      <div className="grid gap-5 md:grid-cols-2">
        {SUBJECTS.map((s) => {
          const subject = L.subjects.find((x) => x.subject === s.slug)!;
          const current = currentChapterIndex(subject, L.state);
          return (
            <Card key={s.slug} title={s.title}>
              <ul className="space-y-1">
                {subject.chapters.map((ch, i) => {
                  const o = ch.osce_stations[0];
                  const ready = ch.pearls.filter((p) => p.is_core).every((p) => L.state.progress[p.slug]?.status === "mastered");
                  const score = best.get(o.slug);
                  return (
                    <li key={o.slug}>
                      <button type="button" onClick={() => setOpen({ osce: o, subject: s.slug, chapter: ch.title })} className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left text-sm hover:bg-paper">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{o.title}</span>
                          <span className="block truncate text-xs text-ink-soft">
                            Ch {i + 1}. {ch.title}
                          </span>
                        </span>
                        {score != null ? (
                          <Chip tone={score >= OSCE_PASS ? "teal" : "coral"}>{score}/6</Chip>
                        ) : ready ? (
                          <Chip tone="accent">Ready</Chip>
                        ) : i === current ? (
                          <Chip>This chapter</Chip>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Card>
          );
        })}
      </div>

      <Modal open={open !== null} onClose={() => setOpen(null)} wide>
        {open && (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-accent">Junior OSCE</p>
              <h2 className="text-xl font-semibold">{open.osce.title}</h2>
              <p className="text-sm text-ink-soft">{open.chapter}</p>
            </div>
            <OsceDetail osce={open.osce} />
            {L.child && (
              <LogOsceForm
                osce={open.osce}
                onSave={async (scores, mood, notes) => {
                  await L.recordOsce({ slug: open.osce.slug, subject: open.subject, scores, mood, notes });
                  setOpen(null);
                }}
              />
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
