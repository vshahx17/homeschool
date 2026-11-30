"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Card, PageTitle } from "@/components/parent/Card";
import { AvItemView, Chip, LogOsceForm, LogPearlForm, OsceDetail, PearlDetail } from "@/components/parent/ContentDetail";
import { Modal } from "@/components/ui/Modal";
import { osceIndex, pearlIndex, type SubjectSlug } from "@/lib/curriculum";
import { addDays, defaultPacing, effectiveMode, isoDate, planDay, type PacingMode, type PlanItem } from "@/lib/learning/engine";
import { useLearning } from "@/lib/learning/use-learning";
import { SUBJECTS } from "@/lib/types";

const MODE_LABEL: Record<PacingMode, string> = { accelerate: "Accelerating", steady: "Steady", consolidate: "Consolidating" };
const MODE_TONE: Record<PacingMode, "teal" | "plain" | "coral"> = { accelerate: "teal", steady: "plain", consolidate: "coral" };
const ITEM_ICON: Record<PlanItem["kind"], string> = { spark: "✨", pearl: "🫧", review: "🔁", osce: "🎯", av_check: "🎧", practice: "🧱", mixed: "🔀", checkin: "🙂" };

export default function Today() {
  const L = useLearning();
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<PlanItem | null>(null);
  const grade = L.child?.grade_level ?? "2";
  const date = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return d;
  }, [offset]);
  const plan = useMemo(() => planDay(L.subjects, L.state, date), [L.subjects, L.state, date]);
  const pearls = useMemo(() => pearlIndex(grade), [grade]);
  const osces = useMemo(() => osceIndex(grade), [grade]);
  const today = isoDate(new Date());
  const due = L.state.reviews.filter((r) => r.due_date <= today);
  const upcoming = L.state.reviews.filter((r) => r.due_date > today && r.due_date <= addDays(today, 14));
  const dateLabel = date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  return (
    <>
      <PageTitle title={`Today${L.child ? ` for ${L.child.name}` : ""}`} subtitle={dateLabel} />
      {!L.child && <Notice>Pick a child on the home screen to plan their day.</Notice>}
      {L.child && !L.state.placement && !L.loading && (
        <Notice>
          No placement yet, so every subject starts at a steady middle level.{" "}
          <Link href="/mission/diagnostic" className="font-medium text-accent underline">
            Run the 4-day diagnostic
          </Link>{" "}
          to set the starting point.
        </Notice>
      )}
      {L.error && <Notice tone="coral">{L.error}</Notice>}

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <Card
          title={plan.weekend ? "Weekend plan" : "Today's queue"}
          aside={
            <div className="flex items-center gap-2 text-sm">
              <button type="button" aria-label="Previous day" className="rounded-full px-2 ring-1 ring-line" onClick={() => setOffset((o) => o - 1)}>
                ‹
              </button>
              <span className="font-medium text-ink-soft">{plan.minutes} min</span>
              <button type="button" aria-label="Next day" className="rounded-full px-2 ring-1 ring-line" onClick={() => setOffset((o) => o + 1)}>
                ›
              </button>
            </div>
          }
        >
          <ol className="space-y-4">
            {plan.blocks.map((b, i) => (
              <li key={b.label}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-semibold">
                    <span className="mr-2 inline-grid h-6 w-6 place-items-center rounded-full bg-paper text-xs ring-1 ring-line">{i + 1}</span>
                    {b.label}
                  </p>
                  <p className="text-sm text-ink-soft">{b.minutes} min</p>
                </div>
                <ul className="mt-2 space-y-1.5 pl-8">
                  {b.items.map((it, j) => {
                    const clickable = it.kind === "pearl" || it.kind === "review" || it.kind === "osce" || it.kind === "practice" || it.kind === "mixed";
                    const body = (
                      <>
                        <span aria-hidden>{ITEM_ICON[it.kind]}</span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-baseline gap-x-2">
                            <span className="font-medium">{it.title}</span>
                            {it.kind === "pearl" && it.variant !== "full" && <Chip tone={it.variant === "stretch" ? "teal" : "accent"}>{it.variant === "stretch" ? "Stretch" : "Quick check"}</Chip>}
                            {it.kind === "review" && <Chip tone={it.reviewKind === "remediation" ? "coral" : "accent"}>{it.reviewKind === "remediation" ? "Review" : "Reinforce"}</Chip>}
                          </span>
                          <span className="block text-sm text-ink-soft">{"reason" in it ? it.reason : it.detail}</span>
                        </span>
                        <span className="shrink-0 text-sm text-ink-soft">{it.minutes}′</span>
                      </>
                    );
                    return (
                      <li key={j}>
                        {clickable ? (
                          <button type="button" onClick={() => setOpen(it)} className="flex w-full gap-3 rounded-xl p-2 text-left hover:bg-paper">
                            {body}
                          </button>
                        ) : (
                          <div className="flex gap-3 p-2">{body}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-xs text-ink-soft">Tap a Pearl, review or OSCE for the lesson script, answer key and to log how it went.</p>
        </Card>

        <div className="space-y-5">
          <Card title="Adaptive pacing">
            <ul className="space-y-2.5 text-sm">
              {SUBJECTS.map((s) => {
                const p = L.state.pacing[s.slug] ?? defaultPacing();
                const mode = effectiveMode(p);
                return (
                  <li key={s.slug} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">{s.title}</p>
                      <p className="text-xs text-ink-soft">
                        Level {p.difficulty_target.toFixed(1)}
                        {p.accuracy_ema != null && ` · ${Math.round(p.accuracy_ema)}% avg`}
                        {p.mood_ema != null && ` · mood ${p.mood_ema.toFixed(1)}/5`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Chip tone={MODE_TONE[mode]}>{MODE_LABEL[mode]}</Chip>
                      <select
                        aria-label={`Pacing for ${s.title}`}
                        value={p.parent_override ?? ""}
                        disabled={!L.child}
                        onChange={(e) => L.setOverride(s.slug, (e.target.value || null) as PacingMode | null)}
                        className="rounded-lg bg-paper px-1 py-0.5 text-xs ring-1 ring-line"
                      >
                        <option value="">Auto</option>
                        <option value="accelerate">Faster</option>
                        <option value="steady">Steady</option>
                        <option value="consolidate">Slower</option>
                      </select>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-xs text-ink-soft">
              3 strong, happy results in a row speed a subject up. 2 struggles or a sad smiley slow it down. Mastered ideas come back at 3, 10, 30, 60 and 120 days.
            </p>
          </Card>

          <Card title="Reviews" aside={<span className="text-sm text-ink-soft">{due.length} due</span>}>
            {due.length + upcoming.length === 0 ? (
              <p className="text-sm text-ink-soft">Nothing queued yet. Pearls under 75% and OSCEs under 4/6 come back after 7 days; mastered Pearls resurface for reinforcement.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {[...due, ...upcoming].slice(0, 8).map((r) => {
                  const title = r.source === "pearl" ? pearls.get(r.slug)?.pearl.title : osces.get(r.slug)?.osce.title;
                  return (
                    <li key={r.id} className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate">{title ?? r.slug}</span>
                      <span className={`shrink-0 text-xs ${r.due_date <= today ? "font-medium text-coral-island" : "text-ink-soft"}`}>
                        {r.due_date <= today ? "Due" : new Date(r.due_date + "T12:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card title="This week">
            <ul className="space-y-1 text-sm text-ink-soft">
              <li>Math & Logic every day</li>
              <li>Mon / Thu: Language Arts</li>
              <li>Tue: Science · Wed: Digital Making · Fri: Humanities</li>
              <li>Wed / Fri: OSCE station when a chapter is ready</li>
            </ul>
          </Card>
        </div>
      </div>

      <Modal open={open !== null} onClose={() => setOpen(null)} wide>
        {open && <ItemSheet item={open} grade={grade} learning={L} onDone={() => setOpen(null)} />}
      </Modal>
    </>
  );
}

function ItemSheet({ item, grade, learning, onDone }: { item: PlanItem; grade: string; learning: ReturnType<typeof useLearning>; onDone: () => void }) {
  const pearls = pearlIndex(grade);
  const osces = osceIndex(grade);
  if (item.kind === "osce" || (item.kind === "review" && item.source === "osce")) {
    const ref = osces.get(item.slug);
    if (!ref) return <p>Station not found.</p>;
    // An OSCE review uses the chapter's alternate station when there is one.
    const station = item.kind === "review" ? (ref.chapter.osce_stations.find((o) => o.slug !== item.slug) ?? ref.osce) : ref.osce;
    return (
      <div className="space-y-4">
        <Header kicker={item.kind === "review" ? "OSCE review" : "Junior OSCE"} title={station.title} sub={ref.chapter.title} />
        <OsceDetail osce={station} />
        <LogOsceForm
          osce={station}
          onSave={async (scores, mood, notes) => {
            await learning.recordOsce({ slug: item.slug, subject: ref.subject as SubjectSlug, scores, mood, notes });
            onDone();
          }}
        />
      </div>
    );
  }
  if (item.kind === "mixed") {
    const refs = item.slugs.map((s) => pearls.get(s)).filter((r) => r != null);
    return (
      <div className="space-y-4">
        <Header kicker="Mixed practice" title="One question from each" sub="Ask them in this order, out loud or on paper. No re-teaching unless he's stuck." />
        <ol className="space-y-3">
          {refs.map((r, k) => {
            const q = r.pearl.review.items[0] ?? r.pearl.check.items[0];
            return (
              <li key={r.pearl.slug}>
                <p className="mb-1 text-sm font-medium">
                  {r.pearl.title} <span className="text-ink-soft">· {r.chapter.title}</span>
                </p>
                <ul>{q && <AvItemView item={q} n={k + 1} />}</ul>
              </li>
            );
          })}
        </ol>
        <p className="text-sm text-ink-soft">If he misses one, open that Pearl from the roadmap and log a review; it will come back in 7 days.</p>
      </div>
    );
  }
  if (item.kind === "pearl" || item.kind === "review" || item.kind === "practice") {
    const ref = pearls.get(item.slug);
    if (!ref) return <p>Pearl not found.</p>;
    const isReview = item.kind === "review";
    return (
      <div className="space-y-4">
        <Header kicker={isReview ? "5-minute review" : item.kind === "practice" ? "Practice" : "Pearl"} title={ref.pearl.title} sub={ref.chapter.title} />
        {item.kind === "practice" && <p className="rounded-xl bg-amber-island/10 p-3 text-sm ring-1 ring-amber-island/30">{item.detail}</p>}
        <PearlDetail pearl={ref.pearl} />
        {item.kind !== "practice" && (
          <LogPearlForm
            pearl={ref.pearl}
            isReview={isReview}
            onSave={async (score, mood) => {
              await learning.recordPearl({ slug: item.slug, subject: ref.subject, score, mood, isReview });
              onDone();
            }}
          />
        )}
      </div>
    );
  }
  return null;
}

function Header({ kicker, title, sub }: { kicker: string; title: string; sub: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-accent">{kicker}</p>
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="text-sm text-ink-soft">{sub}</p>
    </div>
  );
}

function Notice({ children, tone = "accent" }: { children: React.ReactNode; tone?: "accent" | "coral" }) {
  return <p className={`mb-5 rounded-2xl p-4 text-sm ring-1 ${tone === "coral" ? "bg-coral-island/10 ring-coral-island/30" : "bg-accent/5 ring-accent/20"}`}>{children}</p>;
}
