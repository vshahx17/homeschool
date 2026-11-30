"use client";

import { useState } from "react";
import { Card, PageTitle } from "@/components/parent/Card";
import { Chip, OsceDetail, PearlDetail } from "@/components/parent/ContentDetail";
import { AVATAR_BG } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { curriculumStats, type OsceStation, type Pearl, type SubjectSlug } from "@/lib/curriculum";
import { currentChapterIndex, pearlStatus } from "@/lib/learning/engine";
import { useLearning } from "@/lib/learning/use-learning";
import { SUBJECTS } from "@/lib/types";

const STATUS = {
  mastered: { label: "Mastered", dot: "bg-teal-island" },
  needs_review: { label: "Review queued", dot: "bg-coral-island" },
  ready: { label: "Ready", dot: "bg-accent" },
  locked: { label: "Later", dot: "bg-line" },
} as const;

export default function Roadmap() {
  const L = useLearning();
  const [tab, setTab] = useState<SubjectSlug>("math");
  const [open, setOpen] = useState<{ pearl?: Pearl; osce?: OsceStation; chapter: string } | null>(null);
  const subject = L.subjects.find((s) => s.subject === tab)!;
  const stats = curriculumStats(L.child?.grade_level ?? "2");
  const current = currentChapterIndex(subject, L.state);

  return (
    <>
      <PageTitle
        title="Subject roadmap"
        subtitle={`Year 1 (advanced Grade 2–3): ${stats.chapters} chapters, ${stats.pearls} Pearls and ${stats.osce} OSCE stations across ${stats.subjects} subjects. The quarters are a guide; the engine moves faster or slower.`}
      />
      <div className="-mx-1 mb-5 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist">
        {SUBJECTS.map((s) => (
          <button
            key={s.slug}
            role="tab"
            aria-selected={tab === s.slug}
            onClick={() => setTab(s.slug)}
            className={`flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium ring-1 ${tab === s.slug ? "bg-ink text-white ring-ink" : "bg-white ring-line"}`}
          >
            <span className={`h-2.5 w-2.5 rounded-full ${AVATAR_BG[s.color]}`} aria-hidden />
            {s.title}
          </button>
        ))}
      </div>
      <p className="mb-5 max-w-3xl text-sm text-ink-soft">{subject.approach}</p>

      {[1, 2, 3, 4].map((q) => {
        const chapters = subject.chapters.map((c, i) => ({ c, i })).filter(({ c }) => c.quarter === q);
        if (!chapters.length) return null;
        return (
          <section key={q} className="mb-6">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-soft">Quarter {q}</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {chapters.map(({ c, i }) => (
                <Card key={c.slug} title={`Ch ${i + 1}. ${c.title}`} aside={i === current ? <Chip tone="accent">Now</Chip> : undefined}>
                  <p className="text-sm text-ink-soft">{c.big_idea}</p>
                  <ul className="mt-3 space-y-1">
                    {c.pearls.map((p) => {
                      const st = STATUS[pearlStatus(p, i, subject, L.state)];
                      return (
                        <li key={p.slug}>
                          <button type="button" onClick={() => setOpen({ pearl: p, chapter: c.title })} className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left text-sm hover:bg-paper">
                            <span className={`h-2 w-2 shrink-0 rounded-full ${st.dot}`} title={st.label} />
                            <span className="min-w-0 flex-1 truncate">{p.title}</span>
                            {!p.is_core && <Chip tone="teal">Stretch</Chip>}
                            {p.depth === "outline" && <Chip tone="amber">Outline</Chip>}
                            <span className="shrink-0 text-xs text-ink-soft">{p.minutes}′</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line pt-3">
                    {c.osce_stations.map((o, k) => (
                      <button key={o.slug} type="button" onClick={() => setOpen({ osce: o, chapter: c.title })} className="rounded-full bg-paper px-2.5 py-1 text-xs ring-1 ring-line hover:ring-accent">
                        🎯 {o.title}
                        {k > 0 && !/alternate/i.test(o.title) && <span className="text-ink-soft"> (alternate)</span>}
                      </button>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          </section>
        );
      })}
      <p className="text-xs text-ink-soft">
        <span className="mr-3">● Teal mastered</span>
        <span className="mr-3">● Blue ready</span>
        <span className="mr-3">● Coral review queued</span>
        <span>“Outline” Pearls come straight from the year plan with its questions; they get the full spark and review set before that quarter.</span>
      </p>

      <Modal open={open !== null} onClose={() => setOpen(null)} wide>
        {open && (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-accent">{open.pearl ? "Pearl" : "OSCE station"}</p>
              <h2 className="text-xl font-semibold">{open.pearl?.title ?? open.osce?.title}</h2>
              <p className="text-sm text-ink-soft">{open.chapter}</p>
            </div>
            {open.pearl && <PearlDetail pearl={open.pearl} />}
            {open.osce && <OsceDetail osce={open.osce} />}
          </div>
        )}
      </Modal>
    </>
  );
}
