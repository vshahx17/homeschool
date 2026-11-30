"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, PageTitle } from "@/components/parent/Card";
import { Chip } from "@/components/parent/ContentDetail";
import { DIAGNOSTIC, type DiagnosticItem, type Tier } from "@/lib/curriculum";
import { computePlacement, type DiagnosticScores } from "@/lib/learning/engine";
import { useLearning } from "@/lib/learning/use-learning";
import { SUBJECTS } from "@/lib/types";

type Draft = { scores: DiagnosticScores; notes: Record<string, string>; interests: string[] };
const emptyDraft = (): Draft => ({ scores: {}, notes: {}, interests: [] });
const draftKey = (childId: string) => `lq:diagnostic-draft:${childId}:v1`;
const TIER_LABEL: Record<Tier, string> = { tier_1_solid: "Tier 1 · Core", tier_2_accelerated: "Tier 2 · Accelerated", tier_3_gifted: "Tier 3 · Gifted" };

export default function Diagnostic() {
  const L = useLearning();
  const childId = L.child?.id ?? null;
  const [day, setDay] = useState(1);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [applied, setApplied] = useState(false);
  const [saving, setSaving] = useState(false);

  // Drafts are kept on this device so the four evenings can be scored separately.
  useEffect(() => {
    if (!childId) return;
    try {
      const raw = window.localStorage.getItem(draftKey(childId));
      setDraft(raw ? { ...emptyDraft(), ...JSON.parse(raw) } : emptyDraft());
    } catch {
      setDraft(emptyDraft());
    }
  }, [childId]);
  const update = (fn: (d: Draft) => Draft) =>
    setDraft((d) => {
      const next = fn(d);
      try {
        if (childId) window.localStorage.setItem(draftKey(childId), JSON.stringify(next));
      } catch {
        /* storage blocked */
      }
      return next;
    });

  const placement = useMemo(() => computePlacement(DIAGNOSTIC, draft.scores, draft.interests), [draft]);
  const scoredItems = DIAGNOSTIC.days.flatMap((d) => d.items.filter((i) => !i.unscored));
  const scoredCount = scoredItems.filter((i) => draft.scores[i.key] != null).length;
  const d = DIAGNOSTIC.days.find((x) => x.day === day)!;
  const existing = L.state.placement;

  return (
    <>
      <PageTitle title={DIAGNOSTIC.title} subtitle={DIAGNOSTIC.intro} />
      {existing && (
        <p className="mb-5 rounded-2xl bg-teal-island/10 p-4 text-sm ring-1 ring-teal-island/30">
          Placed on {new Date(existing.completed_at).toLocaleDateString()} at <strong>{TIER_LABEL[existing.tier]}</strong>. Running it again updates each subject’s starting level.
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist">
            {DIAGNOSTIC.days.map((x) => {
              const items = x.items.filter((i) => !i.unscored);
              const done = items.every((i) => draft.scores[i.key] != null) && (x.items.some((i) => i.unscored) ? draft.interests.length > 0 : true);
              return (
                <button
                  key={x.day}
                  role="tab"
                  aria-selected={day === x.day}
                  onClick={() => setDay(x.day)}
                  className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-medium ring-1 ${day === x.day ? "bg-ink text-white ring-ink" : "bg-white ring-line"}`}
                >
                  {done ? "✓ " : ""}Day {x.day}
                </button>
              );
            })}
          </div>

          <Card title={`Day ${d.day}: ${d.title}`} aside={<span className="text-sm text-ink-soft">{d.minutes} min</span>}>
            <p className="text-sm italic text-ink-soft">Say: “{d.framing}”</p>
            {d.passage && (
              <div className="mt-3 rounded-xl bg-paper p-4 ring-1 ring-line">
                <p className="font-semibold">{d.passage.title}</p>
                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{d.passage.text}</p>
              </div>
            )}
          </Card>

          {d.items.map((item, i) => (
            <ItemCard
              key={item.key}
              n={i + 1}
              item={item}
              score={draft.scores[item.key] ?? null}
              note={draft.notes[item.key] ?? ""}
              interests={draft.interests}
              onScore={(s) => update((x) => ({ ...x, scores: { ...x.scores, [item.key]: x.scores[item.key] === s ? null : s } }))}
              onNote={(v) => update((x) => ({ ...x, notes: { ...x.notes, [item.key]: v } }))}
              onInterest={(tag) => update((x) => ({ ...x, interests: x.interests.includes(tag) ? x.interests.filter((t) => t !== tag) : [...x.interests, tag] }))}
            />
          ))}
        </div>

        <div className="space-y-5 lg:sticky lg:top-4 lg:self-start">
          <Card title="Placement preview" aside={<span className="text-sm text-ink-soft">{scoredCount}/{scoredItems.length} scored</span>}>
            <p className="text-lg font-semibold">{TIER_LABEL[placement.tier]}</p>
            <p className="text-sm text-ink-soft">{DIAGNOSTIC.placement.tracks.find((t) => t.tier === placement.tier)?.profile}</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {DIAGNOSTIC.days.map((x) => (
                <li key={x.day} className="flex justify-between">
                  <span>Day {x.day}</span>
                  <span className="text-ink-soft">{placement.domain_percent[x.domain] ?? 0}%</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 space-y-2 border-t border-line pt-3 text-sm">
              {SUBJECTS.map((s) => {
                const p = placement.subjects[s.slug];
                const track = DIAGNOSTIC.placement.tracks.find((t) => t.tier === p.tier)?.tracks[s.slug];
                return (
                  <div key={s.slug}>
                    <p className="flex justify-between font-medium">
                      <span>{s.title}</span>
                      <span>Level {p.difficulty_target.toFixed(1)}</span>
                    </p>
                    <p className="text-xs text-ink-soft">{track}</p>
                  </div>
                );
              })}
            </div>
            {placement.executive_low && <p className="mt-3 text-xs text-coral-island">Day 4 suggests frustration is hard right now, so every subject starts half a level gentler.</p>}
            <button
              type="button"
              disabled={!childId || scoredCount < scoredItems.length || saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await L.completeDiagnostic({
                    placement,
                    results: DIAGNOSTIC.days.flatMap((x) => x.items.map((i) => ({ day: x.day, domain: x.domain, key: i.key, score: draft.scores[i.key] ?? null, note: draft.notes[i.key] || undefined }))),
                    summary: `${TIER_LABEL[placement.tier]}. Interests: ${draft.interests.join(", ") || "none picked"}.`,
                  });
                  setApplied(true);
                } finally {
                  setSaving(false);
                }
              }}
              className="mt-4 w-full rounded-full bg-ink py-3 font-medium text-white disabled:opacity-40"
            >
              {saving ? "Applying…" : applied ? "Applied ✓" : "Apply placement"}
            </button>
            <p className="mt-2 text-xs text-ink-soft">Score every item to apply. You can re-run the diagnostic later; the engine also keeps adjusting from daily results.</p>
          </Card>
          <Card title="Ground rules">
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">
              {DIAGNOSTIC.ground_rules.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}

function ItemCard({
  n,
  item,
  score,
  note,
  interests,
  onScore,
  onNote,
  onInterest,
}: {
  n: number;
  item: DiagnosticItem;
  score: 0 | 1 | 2 | null;
  note: string;
  interests: string[];
  onScore: (s: 0 | 1 | 2) => void;
  onNote: (v: string) => void;
  onInterest: (tag: string) => void;
}) {
  return (
    <Card title={`${n}. ${item.title}`} aside={<span className="text-sm text-ink-soft">{item.minutes} min</span>}>
      <div className="space-y-3 text-sm">
        {item.materials.length > 0 && <p className="text-ink-soft">Materials: {item.materials.join(", ")}</p>}
        <p className="rounded-xl bg-paper p-3 font-medium ring-1 ring-line">“{item.say}”</p>
        {item.answer && (
          <p>
            <span className="font-medium">Answer:</span> {item.answer}
          </p>
        )}
        <div>
          <p className="font-medium">Look for</p>
          <ul className="list-disc pl-5 text-ink-soft">
            {item.look_for.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
        {item.unscored ? (
          <div>
            <p className="mb-2 font-medium">Tap his top picks (2–4)</p>
            <div className="flex flex-wrap gap-1.5">
              {DIAGNOSTIC.interests.map((o) => (
                <button
                  key={o.tag}
                  type="button"
                  onClick={() => onInterest(o.tag)}
                  className={`rounded-full px-3 py-1.5 ring-1 ${interests.includes(o.tag) ? "bg-accent text-white ring-accent" : "bg-paper ring-line"}`}
                >
                  {o.emoji} {o.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="grid gap-1.5 sm:grid-cols-3">
              {(["0", "1", "2"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => onScore(Number(k) as 0 | 1 | 2)}
                  className={`rounded-xl p-2.5 text-left text-xs ring-1 ${score === Number(k) ? "bg-accent text-white ring-accent" : "bg-paper ring-line"}`}
                >
                  <span className="block text-base font-semibold">{k}</span>
                  {item.scoring[k]}
                </button>
              ))}
            </div>
            {score === 2 && item.probe_up && (
              <p className="rounded-xl bg-teal-island/10 p-3 ring-1 ring-teal-island/30">
                <Chip tone="teal">Go higher</Chip> {item.probe_up}
              </p>
            )}
            {score === 0 && item.probe_down && (
              <p className="rounded-xl bg-amber-island/10 p-3 ring-1 ring-amber-island/30">
                <Chip tone="amber">Step down</Chip> {item.probe_down}
              </p>
            )}
          </>
        )}
        <textarea value={note} onChange={(e) => onNote(e.target.value)} placeholder="Notes: what he said, how he approached it" className="h-16 w-full rounded-xl bg-paper p-3 ring-1 ring-line" />
      </div>
    </Card>
  );
}
