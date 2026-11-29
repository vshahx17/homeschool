"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { gradeLabel, type Child } from "@/lib/types";

/** The "Who's learning today?" dropdown. Shows name, age and grade for each child. */
export function ProfileSelect({
  profiles,
  value,
  onChange,
}: {
  profiles: Child[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = profiles.find((p) => p.id === value) ?? null;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative w-full">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-4 rounded-3xl bg-white/10 p-4 text-left ring-1 ring-white/15 transition hover:bg-white/15"
      >
        {selected ? (
          <>
            <Avatar child={selected} />
            <span className="flex-1">
              <span className="block font-display text-2xl font-semibold">{selected.name}</span>
              <span className="block text-sm text-pearl/70">
                Age {selected.age} · {gradeLabel(selected.grade_level)}
              </span>
            </span>
          </>
        ) : (
          <span className="flex-1 py-3 font-display text-xl text-pearl/80">Choose your explorer…</span>
        )}
        <motion.span animate={{ rotate: open ? 180 : 0 }} className="text-2xl text-pearl/70" aria-hidden>
          ⌄
        </motion.span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="absolute z-20 mt-2 w-full overflow-hidden rounded-3xl bg-night-800 p-2 shadow-2xl ring-1 ring-white/15"
          >
            {profiles.map((p) => (
              <li key={p.id} role="option" aria-selected={p.id === value}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(p.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left transition hover:bg-white/10 ${
                    p.id === value ? "bg-white/10" : ""
                  }`}
                >
                  <Avatar child={p} size="sm" />
                  <span className="flex-1">
                    <span className="block font-display text-lg font-medium">{p.name}</span>
                    <span className="block text-xs text-pearl/60">
                      Age {p.age} · {gradeLabel(p.grade_level)}
                    </span>
                  </span>
                  <span className="text-sm text-glow">{p.xp_points} XP</span>
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
