"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import { Island } from "@/components/kid/Island";
import { SmileyScale } from "@/components/kid/SmileyScale";
import { Modal } from "@/components/ui/Modal";
import { useAppState } from "@/lib/app-state";
import { CURRICULUM_OUTLINE } from "@/lib/curriculum-outline";
import { SUBJECTS, type Subject } from "@/lib/types";

const LANDMARK = { math: "peaks", ela: "reef", science: "gear", humanities: "compass" } as const;

export default function WorldMap() {
  const { activeChild, recordFeedback } = useAppState();
  const [open, setOpen] = useState<Subject | null>(null);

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
              {CURRICULUM_OUTLINE[open.slug].map((ch, i) => (
                <li key={ch.title} className={`rounded-2xl p-4 ring-1 ring-white/10 ${i === 0 ? "bg-white/10" : "bg-white/5 opacity-60"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-lg font-medium">
                      {i + 1}. {ch.title}
                    </span>
                    {i > 0 && <span aria-label="Locked">🔒</span>}
                  </div>
                  <div className="mt-2 flex gap-1.5" aria-label={`${ch.pearls.length} Pearls`}>
                    {ch.pearls.map((p) => (
                      <span key={p} title={p} className="h-3.5 w-3.5 rounded-full bg-[radial-gradient(circle_at_35%_30%,#fffdf6,#ffe6a8_60%,#c9a35a)] opacity-80" />
                    ))}
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-5 rounded-2xl bg-glow/10 p-3 text-center text-sm text-glow">Pearls open here soon. Ask a grown-up which one is today&apos;s!</p>
          </div>
        )}
      </Modal>
    </>
  );
}
