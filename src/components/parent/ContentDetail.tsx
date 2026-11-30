"use client";

import { Fragment, useState } from "react";
import { SmileyScale } from "@/components/kid/SmileyScale";
import type { AvItem, OsceStation, Pearl } from "@/lib/curriculum";
import type { Mood } from "@/lib/learning/engine";

/** Tiny renderer for the concept text: **bold** and `code`, paragraphs on blank lines. */
export function Rich({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`space-y-2 ${className}`}>
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i}>
          {para.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, j) =>
            part.startsWith("**") ? (
              <strong key={j}>{part.slice(2, -2)}</strong>
            ) : part.startsWith("`") ? (
              <code key={j} className="rounded bg-paper px-1 ring-1 ring-line">
                {part.slice(1, -1)}
              </code>
            ) : (
              <Fragment key={j}>{part}</Fragment>
            ),
          )}
        </p>
      ))}
    </div>
  );
}

const KIND_LABEL: Record<AvItem["kind"], string> = { choice: "Multiple choice", number: "Number", order: "Put in order", sort: "Sort", balance: "Balance scale", voice: "Say it aloud" };

/** One AV question, with the answer key for the parent. */
export function AvItemView({ item, n }: { item: AvItem; n: number }) {
  return (
    <li className="rounded-xl bg-paper p-3 ring-1 ring-line">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">
        {n}. {KIND_LABEL[item.kind]}
      </p>
      <p className="mt-1 font-medium">{item.prompt}</p>
      {item.kind === "choice" && (
        <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
          {item.choices.map((c, i) => (
            <li key={c} className={`rounded-lg px-2 py-1 ring-1 ${i === item.answer ? "bg-teal-island/15 font-medium ring-teal-island/50" : "ring-line"}`}>
              {i === item.answer ? "✓ " : ""}
              {c}
            </li>
          ))}
        </ul>
      )}
      {item.kind === "balance" && (
        <p className="mt-1 text-sm">
          {item.left} ⚖️ {item.right} · answer <strong>{item.answer}</strong>
        </p>
      )}
      {item.kind === "number" && (
        <p className="mt-1 text-sm">
          Answer: <strong>{item.answer}</strong> {item.unit}
        </p>
      )}
      {item.kind === "order" && <p className="mt-1 text-sm">Correct order: {item.items.join(" → ")}</p>}
      {item.kind === "sort" && (
        <ul className="mt-1 text-sm">
          {item.buckets.map((b) => (
            <li key={b.label}>
              <strong>{b.label}:</strong> {b.items.join(", ")}
            </li>
          ))}
        </ul>
      )}
      {item.kind === "voice" && (
        <ul className="mt-1 list-disc pl-5 text-sm text-ink-soft">
          {item.look_for.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
      {"explain" in item && item.explain && <p className="mt-1.5 text-sm text-ink-soft">Why: {item.explain}</p>}
    </li>
  );
}

export function PearlDetail({ pearl }: { pearl: Pearl }) {
  const [showReview, setShowReview] = useState(false);
  const review = pearl.review.items.length ? pearl.review.items : pearl.check.items;
  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap gap-1.5 text-xs">
        <Chip>{pearl.minutes} min</Chip>
        <Chip>Difficulty {pearl.difficulty}/5</Chip>
        <Chip>{pearl.is_core ? "Core" : "Stretch"}</Chip>
        {pearl.depth === "outline" && <Chip tone="amber">Outline: questions from the year plan</Chip>}
      </div>
      <section>
        <H>Hook</H>
        <p className="italic">{pearl.spark.hook}</p>
      </section>
      <section>
        <H>Concept spark</H>
        <Rich text={pearl.spark.concept} />
      </section>
      {pearl.spark.cpa && (
        <section>
          <H>Concrete → Pictorial → Abstract</H>
          <ol className="space-y-1">
            <li>
              <strong>Concrete:</strong> {pearl.spark.cpa.concrete}
            </li>
            <li>
              <strong>Pictorial:</strong> {pearl.spark.cpa.pictorial}
            </li>
            <li>
              <strong>Abstract:</strong> {pearl.spark.cpa.abstract}
            </li>
          </ol>
        </section>
      )}
      <section className="rounded-xl bg-accent/5 p-3 ring-1 ring-accent/20">
        <H>Parent tip</H>
        <p>{pearl.spark.parent_tip}</p>
      </section>
      <section>
        <H>
          AV check ({pearl.check.items.length} questions, pass at {pearl.check.pass_percent}%)
        </H>
        <ol className="space-y-2">
          {pearl.check.items.map((it, i) => (
            <AvItemView key={i} item={it} n={i + 1} />
          ))}
        </ol>
      </section>
      <section>
        <button type="button" className="text-sm font-medium text-accent" onClick={() => setShowReview((v) => !v)}>
          {showReview ? "Hide" : "Show"} the 5-minute review set
        </button>
        {showReview && (
          <ol className="mt-2 space-y-2">
            {review.map((it, i) => (
              <AvItemView key={i} item={it} n={i + 1} />
            ))}
          </ol>
        )}
      </section>
      {pearl.extension && (
        <section>
          <H>Go further</H>
          <p>{pearl.extension}</p>
        </section>
      )}
    </div>
  );
}

export function OsceDetail({ osce }: { osce: OsceStation }) {
  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap gap-1.5 text-xs">
        <Chip>{osce.minutes + 5} min</Chip>
        <Chip>Pass at 4/6</Chip>
      </div>
      <section>
        <H>Set up</H>
        <p>{osce.setup}</p>
      </section>
      <section>
        <H>Materials</H>
        <ul className="list-disc pl-5">
          {osce.materials.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      </section>
      <section className="rounded-xl bg-paper p-3 ring-1 ring-line">
        <H>Read aloud</H>
        <p className="font-medium">{osce.scenario_prompt}</p>
      </section>
      <section className="rounded-xl bg-amber-island/10 p-3 ring-1 ring-amber-island/30">
        <H>The twist (ask after his first answer)</H>
        <p className="font-medium">{osce.twist_question}</p>
      </section>
      <section>
        <H>Rubric (0–2 each)</H>
        <div className="space-y-2">
          {osce.rubric.map((r) => (
            <div key={r.key} className="rounded-xl p-3 ring-1 ring-line">
              <p className="font-medium">{r.label}</p>
              <p className="text-ink-soft">{r.prompt}</p>
              <ul className="mt-1 space-y-0.5">
                {(["2", "1", "0"] as const).map((k) => (
                  <li key={k}>
                    <strong>{k}:</strong> {r.levels[k]}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      {osce.extension && (
        <section>
          <H>Go further</H>
          <p>{osce.extension}</p>
        </section>
      )}
    </div>
  );
}

/** Log a Pearl's AV check: questions right + how it felt. */
export function LogPearlForm({ pearl, isReview, onSave }: { pearl: Pearl; isReview?: boolean; onSave: (score: number, mood: Mood | null) => Promise<void> }) {
  const items = isReview && pearl.review.items.length ? pearl.review.items : pearl.check.items;
  const [right, setRight] = useState<number | null>(null);
  const [mood, setMood] = useState<Mood | null>(null);
  const [saving, setSaving] = useState(false);
  const score = right == null ? null : Math.round((right / items.length) * 100);
  return (
    <div className="space-y-4 rounded-2xl bg-white p-4 ring-1 ring-line">
      <p className="font-medium">How many did he get right? ({items.length} questions)</p>
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: items.length + 1 }, (_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setRight(i)}
            className={`h-10 min-w-10 rounded-full px-3 text-sm font-medium ring-1 ${right === i ? "bg-accent text-white ring-accent" : "bg-paper ring-line"}`}
          >
            {i}
          </button>
        ))}
      </div>
      {score != null && (
        <p className="text-sm text-ink-soft">
          {score}%. {score >= 75 ? "Passed. It will come back later for reinforcement." : "Under 75%, so a 5-minute review is queued for 7 days from now."}
        </p>
      )}
      <SmileyScale prompt="How did it feel for him?" onRate={(r) => setMood(r)} />
      <button
        type="button"
        disabled={score == null || saving}
        onClick={async () => {
          setSaving(true);
          try {
            await onSave(score!, mood);
          } finally {
            setSaving(false);
          }
        }}
        className="w-full rounded-full bg-ink py-3 font-medium text-white disabled:opacity-40"
      >
        {saving ? "Saving…" : "Save result"}
      </button>
    </div>
  );
}

/** Score an OSCE station on the 3 × 0–2 rubric. */
export function LogOsceForm({ osce, onSave }: { osce: OsceStation; onSave: (scores: { concept: number; transfer: number; articulation: number }, mood: Mood | null, notes: string) => Promise<void> }) {
  const [scores, setScores] = useState<Record<string, number>>({});
  const [mood, setMood] = useState<Mood | null>(null);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const complete = osce.rubric.every((r) => scores[r.key] != null);
  const total = Object.values(scores).reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-4 rounded-2xl bg-white p-4 ring-1 ring-line">
      {osce.rubric.map((r) => (
        <div key={r.key}>
          <p className="text-sm font-medium">{r.label}</p>
          <div className="mt-1 grid grid-cols-3 gap-1.5">
            {(["0", "1", "2"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setScores((s) => ({ ...s, [r.key]: Number(k) }))}
                className={`rounded-xl p-2 text-left text-xs ring-1 ${scores[r.key] === Number(k) ? "bg-accent text-white ring-accent" : "bg-paper ring-line"}`}
              >
                <span className="block text-base font-semibold">{k}</span>
                {r.levels[k]}
              </button>
            ))}
          </div>
        </div>
      ))}
      {complete && <p className="text-sm text-ink-soft">{total}/6. {total >= 4 ? "Passed." : "Under 4/6, so an alternate station is queued for 7 days from now."}</p>}
      <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (what he said, where he got stuck)" className="h-20 w-full rounded-xl bg-paper p-3 text-sm ring-1 ring-line" />
      <SmileyScale prompt="How did it feel for him?" onRate={(r) => setMood(r)} />
      <button
        type="button"
        disabled={!complete || saving}
        onClick={async () => {
          setSaving(true);
          try {
            await onSave({ concept: scores.concept, transfer: scores.transfer, articulation: scores.articulation }, mood, notes);
          } finally {
            setSaving(false);
          }
        }}
        className="w-full rounded-full bg-ink py-3 font-medium text-white disabled:opacity-40"
      >
        {saving ? "Saving…" : "Save OSCE"}
      </button>
    </div>
  );
}

export function Chip({ children, tone = "plain" }: { children: React.ReactNode; tone?: "plain" | "amber" | "teal" | "coral" | "accent" }) {
  const cls = {
    plain: "bg-paper text-ink-soft ring-line",
    amber: "bg-amber-island/15 text-ink ring-amber-island/40",
    teal: "bg-teal-island/15 text-ink ring-teal-island/40",
    coral: "bg-coral-island/15 text-ink ring-coral-island/40",
    accent: "bg-accent/10 text-accent ring-accent/30",
  }[tone];
  return <span className={`rounded-full px-2 py-0.5 ring-1 ${cls}`}>{children}</span>;
}

function H({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">{children}</h3>;
}
