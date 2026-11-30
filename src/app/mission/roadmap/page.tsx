"use client";

import { useEffect, useState } from "react";
import { Card, PageTitle } from "@/components/parent/Card";
import { Chip, OsceDetail, PearlDetail } from "@/components/parent/ContentDetail";
import { AVATAR_BG } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { curriculumStats, type OsceStation, type Pearl, type SubjectSlug } from "@/lib/curriculum";
import { currentChapterIndex, entryIndex, gradeEntrySlug, pearlStatus } from "@/lib/learning/engine";
import { useLearning } from "@/lib/learning/use-learning";
import { SUBJECTS, gradeLabel } from "@/lib/types";

const STATUS = {
  mastered: { label: "Mastered", dot: "bg-teal-island" },
  needs_review: { label: "Review queued", dot: "bg-coral-island" },
  ready: { label: "Ready", dot: "bg-accent" },
  locked: { label: "Later", dot: "bg-line" },
  before_start: { label: "Before his starting point", dot: "bg-line/60" },
} as const;

export default function Roadmap() {
  const L = useLearning();
  const [tab, setTab] = useState<SubjectSlug>("math");
  const [open, setOpen] = useState<{ pearl?: Pearl; osce?: OsceStation; chapter: string } | null>(null);
  const subject = L.subjects.find((s) => s.subject === tab)!;
  const stats = curriculumStats();
  const current = currentChapterIndex(subject, L.state);
  const start = entryIndex(subject, L.state);
  const grades = [...new Set(subject.chapters.map((c) => c.grade ?? subject.grade_level))];
  const [grade, setGrade] = useState<string | null>(null);
  // Follow the child: show the grade band of the chapter he's on now, until the parent picks another.
  useEffect(() => setGrade(null), [tab]);
  const shownGrade = grade ?? subject.chapters[current]?.grade ?? grades[0];
  const defaultStart = gradeEntrySlug(subject, L.grade);
  const startHere = (slug: string) => {
    if (!confirm("Start this subject here? Earlier chapters will be skipped, and he can still review them.")) return;
    L.setEntry(tab, slug === defaultStart ? null : slug);
  };

  return (
    <>
      <PageTitle
        title="Subject roadmap"
        subtitle={`One continuous path across ${stats.grades} grade bands: ${stats.chapters} chapters, ${stats.pearls} Pearls and ${stats.osce} OSCE stations in ${stats.subjects} subjects. His grade only sets where each subject starts; after that he keeps going at his own pace.`}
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
      <div className="mb-4 flex flex-wrap items-center gap-2" role="tablist" aria-label="Grade band">
        {grades.map((g) => (
          <button
            key={g}
            role="tab"
            aria-selected={shownGrade === g}
            onClick={() => setGrade(g)}
            className={`rounded-lg px-3 py-1.5 text-sm ring-1 ${shownGrade === g ? "bg-accent text-white ring-accent" : "bg-white ring-line"}`}
          >
            {gradeLabel(g)}
          </button>
        ))}
        <span className="text-sm text-ink-soft">
          Starts at <b className="text-ink">Ch {start + 1}. {subject.chapters[start]?.title}</b>
          {L.state.entry?.[tab] && L.state.entry[tab] !== defaultStart ? " (moved by you)" : ` (${gradeLabel(L.grade)} default)`}
        </span>
      </div>
      <p className="mb-5 max-w-3xl text-sm text-ink-soft">{subject.approach}</p>

      {[1, 2, 3, 4].map((q) => {
        const chapters = subject.chapters.map((c, i) => ({ c, i })).filter(({ c }) => (c.grade ?? subject.grade_level) === shownGrade && c.quarter === q);
        if (!chapters.length) return null;
        return (
          <section key={q} className="mb-6">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-soft">{gradeLabel(shownGrade)} · Quarter {q}</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {chapters.map(({ c, i }) => (
                <Card
                  key={c.slug}
                  title={`Ch ${i + 1}. ${c.title}`}
                  aside={i === current ? <Chip tone="accent">Now</Chip> : i === start ? <Chip tone="teal">Start</Chip> : i < start ? <Chip>Skipped</Chip> : undefined}
                >
                  <p className="text-sm text-ink-soft">{c.big_idea}</p>
                  {!!c.standards?.length && (
                    <details className="mt-2 text-xs text-ink-soft">
                      <summary className="cursor-pointer select-none">Standards ({c.standards.length})</summary>
                      <ul className="mt-1 space-y-0.5">
                        {c.standards.map((s, k) => (
                          <li key={k}>
                            <b className="text-ink">{s.framework}</b> {s.ref}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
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
                    {i !== start && (
                      <button type="button" onClick={() => startHere(c.slug)} className="ml-auto rounded-full px-2.5 py-1 text-xs text-accent hover:bg-accent/10">
                        Start here
                      </button>
                    )}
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
        <span className="mr-3">● Grey later or before his start</span>
        <span>“Start here” moves where a subject begins, for example to skip ahead in math only. Work he has already done is kept.</span>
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
