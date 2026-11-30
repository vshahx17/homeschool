"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Island } from "@/components/kid/Island";
import { SmileyScale } from "@/components/kid/SmileyScale";
import { Modal } from "@/components/ui/Modal";
import { useAppState } from "@/lib/app-state";
import { currentChapterIndex, planDay } from "@/lib/learning/engine";
import { useLearning } from "@/lib/learning/use-learning";
import { SUBJECTS, type Subject } from "@/lib/types";

const LANDMARK = { math: "peaks", ela: "reef", science: "gear", humanities: "compass", digital: "chip" } as const;

export default function WorldMap() {
  const { activeChild, recordFeedback } = useAppState();
  const [open, setOpen] = useState<Subject | null>(null);
  const L = useLearning();
  const content = open ? L.subjects.find((x) => x.subject === open.slug) : undefined;
  const current = content ? currentChapterIndex(content, L.state) : 0;
  const plan = useMemo(() => planDay(L.subjects, L.state, new Date()), [L.subjects, L.state]);
  const adventures = plan.blocks
    .flatMap((b) => b.items)
    .flatMap((i) => (i.kind === "pearl" ? [{ slug: i.slug, title: i.title, subject: i.subject, review: false }] : i.kind === "review" && i.source === "pearl" ? [{ slug: i.slug, title: i.title, subject: i.subject, review: true }] : []));

  return (
    <>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">Hi {activeChild?.name}! Where to today?</h1>
        <p className="mt-1 text-pearl/70">Tap an island to see its Pearls.</p>
      </div>

      <section className="mb-8 rounded-3xl bg-white/5 p-5 ring-1 ring-white/10">
        <SmileyScale
          key={activeChild?.id}
          prompt="How are you feeling right now?"
          onRate={(rating) => (activeChild ? recordFeedback({ childId: activeChild.id, rating, context: "session" }).catch(() => {}) : undefined)}
        />
      </section>

      {adventures.length > 0 && (
        <section className="mb-8">
          <h2 className="font-display text-xl font-semibold">Today&apos;s adventures</h2>
          <p className="text-sm text-pearl/70">Lumi will guide you through each one.</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {adventures.map((a) => {
              const s = SUBJECTS.find((x) => x.slug === a.subject);
              const done = L.state.progress[a.slug]?.status === "mastered" && !a.review;
              return (
                <li key={a.slug + a.review}>
                  <Link
                    href={`/quest/pearl/${a.slug}${a.review ? "?review=1" : ""}`}
                    className="flex items-center gap-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10 hover:bg-white/10"
                  >
                    <span className="text-2xl" aria-hidden>{a.review ? "🔁" : done ? "🫧" : "✨"}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-display text-lg font-medium">{a.title}</span>
                      <span className="text-xs text-pearl/60">
                        {s?.island} · {a.review ? "Quick remember" : "New Pearl"}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="relative grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-10">
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <path d="M25 22 C 50 10, 60 40, 75 30 M75 30 C 85 55, 40 50, 25 72 M25 72 C 45 95, 65 70, 75 80" stroke="#ffd66b" strokeOpacity="0.35" strokeWidth="0.6" strokeDasharray="2 2" fill="none" vectorEffect="non-scaling-stroke" />
        </svg>
        {SUBJECTS.map((s, i) => (
          <motion.button
            key={s.slug}
            type="button"
            onClick={() => setOpen(s)}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}
            whileHover={{ y: -4 }}
            whileTap={{ scale: 0.96 }}
            className={`relative flex flex-col items-center rounded-3xl p-2 text-center outline-none focus-visible:ring-2 focus-visible:ring-glow ${i % 2 ? "translate-y-8" : ""}`}
          >
            <motion.div
              className="aspect-[4/3] w-full max-w-64"
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 5 + i, repeat: Infinity, ease: "easeInOut" }}
            >
              <Island color={s.color} landmark={LANDMARK[s.slug]} />
            </motion.div>
            <span className="mt-1 font-display text-lg font-semibold leading-tight sm:text-xl">{s.island}</span>
            <span className="text-xs text-pearl/60 sm:text-sm">{s.title}</span>
          </motion.button>
        ))}
      </div>

      <Modal open={open !== null} onClose={() => setOpen(null)} tone="dark">
        {open && (
          <div>
            <p className="font-display text-sm uppercase tracking-wider text-glow">{open.title}</p>
            <h2 className="font-display text-3xl font-semibold">{open.island}</h2>
            <p className="mt-1 text-pearl/70">{open.blurb}</p>
            <ol className="mt-5 space-y-3">
              {content?.chapters.map((ch, i) => {
                const unlocked = i <= current;
                return (
                  <li key={ch.slug} className={`rounded-2xl p-4 ring-1 ring-white/10 ${i === current ? "bg-white/10" : unlocked ? "bg-white/5" : "bg-white/5 opacity-50"}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-lg font-medium">
                        {i + 1}. {ch.title}
                      </span>
                      {!unlocked && <span aria-label="Locked">🔒</span>}
                    </div>
                    {unlocked && <p className="mt-1 text-sm text-pearl/70">{ch.big_idea}</p>}
                    <div className="mt-2 flex flex-wrap gap-1.5" aria-label={`${ch.pearls.length} Pearls`}>
                      {ch.pearls.map((p) => {
                        const done = L.state.progress[p.slug]?.status === "mastered";
                        const dot = `h-3.5 w-3.5 rounded-full ${done ? "bg-[radial-gradient(circle_at_35%_30%,#fffdf6,#ffe6a8_60%,#c9a35a)] shadow-[0_0_8px_#ffd66b]" : "bg-white/20 ring-1 ring-white/30"}`;
                        if (i === current)
                          return (
                            <Link key={p.slug} href={`/quest/pearl/${p.slug}`} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 py-1 pl-1.5 pr-3 text-sm ring-1 ring-white/15 hover:bg-white/15">
                              <span className={dot} /> {p.title}
                            </Link>
                          );
                        return unlocked ? (
                          <Link key={p.slug} href={`/quest/pearl/${p.slug}`} title={p.title} aria-label={p.title} className={`${dot} hover:scale-125`} />
                        ) : (
                          <span key={p.slug} title="A Pearl to discover" className={dot} />
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ol>
            <p className="mt-5 rounded-2xl bg-glow/10 p-3 text-center text-sm text-glow">Glowing Pearls are ones you&apos;ve mastered. Tap any Pearl you&apos;ve reached to play it with Lumi!</p>
          </div>
        )}
      </Modal>
    </>
  );
}
