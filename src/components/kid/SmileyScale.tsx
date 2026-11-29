"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";

export type SmileyRating = 1 | 2 | 3 | 4 | 5;

const FACES: { rating: SmileyRating; label: string; color: string; mouth: string; brows?: string; tear?: boolean }[] = [
  { rating: 1, label: "Very sad", color: "#ff6f61", mouth: "M14 30 Q20 23 26 30", brows: "M11 15 L16 12.5 M29 15 L24 12.5", tear: true },
  { rating: 2, label: "A bit sad", color: "#ff9f5a", mouth: "M14 29 Q20 25 26 29" },
  { rating: 3, label: "Okay", color: "#ffd66b", mouth: "M14 27 L26 27" },
  { rating: 4, label: "Happy", color: "#9bd65a", mouth: "M14 25 Q20 30 26 25" },
  { rating: 5, label: "Very happy", color: "#1fb5a6", mouth: "M13 24 Q20 33 27 24 Z" },
];

/**
 * The 5-smiley feeling check (sad → happy). Used after every Pearl, OSCE and session.
 * Big tap targets, no words needed, and every answer is celebrated equally:
 * the point is honesty, not happiness.
 */
export function SmileyScale({
  prompt = "How did that feel?",
  onRate,
  size = "md",
}: {
  prompt?: string;
  onRate: (rating: SmileyRating) => void | Promise<void>;
  size?: "md" | "lg";
}) {
  const [picked, setPicked] = useState<SmileyRating | null>(null);
  const dim = size === "lg" ? "h-16 w-16 sm:h-20 sm:w-20" : "h-12 w-12 sm:h-14 sm:w-14";

  return (
    <div className="text-center">
      <p className="font-display text-xl font-medium">{prompt}</p>
      <div className="mt-3 flex justify-center gap-2 sm:gap-3" role="radiogroup" aria-label={prompt}>
        {FACES.map((f) => {
          const active = picked === f.rating;
          return (
            <motion.button
              key={f.rating}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={f.label}
              disabled={picked !== null}
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.9 }}
              animate={{ scale: active ? 1.18 : picked ? 0.85 : 1, opacity: picked && !active ? 0.4 : 1 }}
              onClick={async () => {
                setPicked(f.rating);
                await onRate(f.rating);
              }}
              className={`${dim} rounded-full outline-none focus-visible:ring-4 focus-visible:ring-glow`}
            >
              <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden>
                <circle cx="20" cy="20" r="19" fill={f.color} />
                <circle cx="14" cy="17" r="2.4" fill="#0b1026" />
                <circle cx="26" cy="17" r="2.4" fill="#0b1026" />
                {f.brows && <path d={f.brows} stroke="#0b1026" strokeWidth="1.8" strokeLinecap="round" />}
                <path d={f.mouth} stroke="#0b1026" strokeWidth="2.2" strokeLinecap="round" fill={f.rating === 5 ? "#0b1026" : "none"} />
                {f.tear && <path d="M10 21 Q8 25 10 26 Q12 25 10 21 Z" fill="#4aa8ff" />}
              </svg>
            </motion.button>
          );
        })}
      </div>
      <AnimatePresence>
        {picked && (
          <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 text-sm text-pearl/80">
            {picked <= 2 ? "Thanks for telling me. We'll take it slower together." : picked === 3 ? "Thanks! Good to know." : "Awesome! Thanks for sharing."}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
