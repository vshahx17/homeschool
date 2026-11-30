"use client";

import { motion } from "framer-motion";
import { useMemo, useState } from "react";
import type { AvItem } from "@/lib/curriculum/types";
import { checkAnswer, type Attempt } from "@/lib/learning/lesson";

/** Renders **bold** from the curriculum text as <strong>. */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("**") && p.endsWith("**") ? (
          <strong key={i} className="font-semibold text-glow">
            {p.slice(2, -2)}
          </strong>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

function shuffled<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  // Never start already in order: that's no puzzle.
  if (a.length > 1 && a.every((x, i) => x === xs[i])) a.push(a.shift()!);
  return a;
}

const btn = "rounded-2xl px-4 py-3 text-left text-[17px] ring-1 transition";

/**
 * One question for the child. `locked` freezes the inputs (after the answer is shown).
 * `reveal` highlights the correct answer, used by the worked example and after a second miss.
 */
export function ItemPlayer({ item, onSubmit, locked = false, reveal = false }: { item: AvItem; onSubmit: (a: Attempt, correct: boolean) => void; locked?: boolean; reveal?: boolean }) {
  const [value, setValue] = useState("");
  const [picked, setPicked] = useState<number | null>(null);
  const pool = useMemo(() => (item.kind === "order" ? shuffled(item.items) : item.kind === "sort" ? shuffled(item.buckets.flatMap((b) => b.items)) : []), [item]);
  const [order, setOrder] = useState<string[]>([]);
  const [placed, setPlaced] = useState<Record<string, string>>({});
  const [holding, setHolding] = useState<string | null>(null);

  const submit = (a: Attempt) => onSubmit(a, checkAnswer(item, a));

  return (
    <div>
      <p className="font-display text-xl font-medium leading-snug sm:text-2xl">
        <Rich text={item.prompt} />
      </p>

      {item.kind === "choice" && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {item.choices.map((c, i) => {
            const right = reveal && i === item.answer;
            return (
              <motion.button
                key={c + i}
                type="button"
                disabled={locked}
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  setPicked(i);
                  submit({ kind: "choice", index: i });
                }}
                className={`${btn} ${right ? "bg-teal-island/30 ring-teal-island" : picked === i ? "bg-white/15 ring-glow" : "bg-white/5 ring-white/15 hover:bg-white/10"}`}
              >
                {right && "✓ "}
                {c}
              </motion.button>
            );
          })}
        </div>
      )}

      {(item.kind === "number" || item.kind === "balance") && (
        <form
          className="mt-4 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) submit({ kind: "number", value });
          }}
        >
          {item.kind === "balance" && (
            <span className="mr-2 text-lg">
              {item.left} ⚖️ {item.right}
            </span>
          )}
          <input
            inputMode="decimal"
            value={reveal ? String(item.answer) : value}
            disabled={locked}
            onChange={(e) => setValue(e.target.value)}
            className="h-14 w-36 rounded-2xl bg-white/10 px-4 text-center font-display text-2xl outline-none ring-1 ring-white/20 focus:ring-glow"
            aria-label="Your answer"
          />
          {item.kind === "number" && item.unit && <span className="text-lg text-pearl/80">{item.unit}</span>}
          {!locked && (
            <button type="submit" className="h-14 rounded-2xl bg-glow px-5 font-display font-semibold text-night-950">
              Check
            </button>
          )}
        </form>
      )}

      {item.kind === "order" && (
        <div className="mt-4">
          <p className="text-sm text-pearl/70">Tap them in order.</p>
          <ol className="mt-2 min-h-12 space-y-1.5">
            {(reveal ? item.items : order).map((x, i) => (
              <li key={x} className="rounded-xl bg-glow/15 px-3 py-2 ring-1 ring-glow/40">
                {i + 1}. {x}
              </li>
            ))}
          </ol>
          {!reveal && (
            <div className="mt-3 flex flex-wrap gap-2">
              {pool
                .filter((x) => !order.includes(x))
                .map((x) => (
                  <button key={x} type="button" disabled={locked} onClick={() => setOrder([...order, x])} className={`${btn} bg-white/5 py-2 ring-white/15`}>
                    {x}
                  </button>
                ))}
            </div>
          )}
          {!locked && (
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => setOrder([])} className="rounded-full px-4 py-2 text-sm ring-1 ring-white/20">
                Start over
              </button>
              <button type="button" disabled={order.length !== item.items.length} onClick={() => submit({ kind: "order", items: order })} className="rounded-full bg-glow px-5 py-2 font-semibold text-night-950 disabled:opacity-40">
                Check
              </button>
            </div>
          )}
        </div>
      )}

      {item.kind === "sort" && (
        <div className="mt-4">
          <p className="text-sm text-pearl/70">Tap a card, then tap the box it belongs in.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {pool
              .filter((x) => !placed[x])
              .map((x) => (
                <button key={x} type="button" disabled={locked} onClick={() => setHolding(x)} className={`${btn} py-2 ${holding === x ? "bg-glow/25 ring-glow" : "bg-white/5 ring-white/15"}`}>
                  {x}
                </button>
              ))}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {item.buckets.map((b) => (
              <button
                key={b.label}
                type="button"
                disabled={locked}
                onClick={() => {
                  if (!holding) return;
                  setPlaced({ ...placed, [holding]: b.label });
                  setHolding(null);
                }}
                className="min-h-24 rounded-2xl bg-white/5 p-3 text-left ring-1 ring-white/15"
              >
                <p className="font-display font-semibold">{b.label}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {(reveal ? b.items : Object.keys(placed).filter((x) => placed[x] === b.label)).map((x) => (
                    <span
                      key={x}
                      onClick={(e) => {
                        if (locked || reveal) return;
                        e.stopPropagation();
                        const next = { ...placed };
                        delete next[x];
                        setPlaced(next);
                      }}
                      className="rounded-lg bg-glow/15 px-2 py-0.5 text-sm"
                    >
                      {x}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
          {!locked && (
            <button type="button" disabled={Object.keys(placed).length !== pool.length} onClick={() => submit({ kind: "sort", placed })} className="mt-3 rounded-full bg-glow px-5 py-2 font-semibold text-night-950 disabled:opacity-40">
              Check
            </button>
          )}
        </div>
      )}
    </div>
  );
}
