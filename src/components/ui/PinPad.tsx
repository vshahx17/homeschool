"use client";

import { motion, useAnimationControls } from "framer-motion";
import { useCallback, useEffect, useState } from "react";

type Props = {
  title: string;
  subtitle?: string;
  length?: number;
  tone?: "dark" | "light";
  /** Return an error message to shake and clear, or null on success. */
  onComplete: (pin: string) => Promise<string | null>;
  onCancel?: () => void;
};

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];

export function PinPad({ title, subtitle, length = 4, tone = "light", onComplete, onCancel }: Props) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const controls = useAnimationControls();

  const press = useCallback(
    (k: string) => {
      if (busy) return;
      setError(null);
      if (k === "⌫") setPin((p) => p.slice(0, -1));
      else if (/^[0-9]$/.test(k)) setPin((p) => (p.length < length ? p + k : p));
    },
    [busy, length],
  );

  useEffect(() => {
    if (pin.length !== length) return;
    let cancelled = false;
    setBusy(true);
    onComplete(pin).then((err) => {
      if (cancelled) return;
      setBusy(false);
      if (err) {
        setError(err);
        setPin("");
        void controls.start({ x: [0, -12, 12, -8, 8, 0], transition: { duration: 0.4 } });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pin, length, onComplete, controls]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("⌫");
      else if (e.key === "Escape") onCancel?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, onCancel]);

  const dark = tone === "dark";
  return (
    <div className={`mx-auto w-full max-w-xs text-center ${dark ? "text-pearl" : "text-ink"}`}>
      <h2 className="text-xl font-semibold">{title}</h2>
      {subtitle && <p className={`mt-1 text-sm ${dark ? "text-pearl/70" : "text-ink-soft"}`}>{subtitle}</p>}
      <motion.div animate={controls} className="my-6 flex justify-center gap-3" aria-label={`${pin.length} of ${length} digits entered`}>
        {Array.from({ length }).map((_, i) => (
          <span
            key={i}
            className={`h-4 w-4 rounded-full border-2 transition-colors ${
              i < pin.length
                ? dark ? "border-glow bg-glow" : "border-accent bg-accent"
                : dark ? "border-pearl/40" : "border-ink-soft/40"
            }`}
          />
        ))}
      </motion.div>
      <p role="alert" className="h-5 text-sm text-coral-island">{error}</p>
      <div className="mt-3 grid grid-cols-3 gap-3">
        {KEYS.map((k, i) =>
          k === "" ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              type="button"
              onClick={() => press(k)}
              disabled={busy}
              aria-label={k === "⌫" ? "Delete" : k}
              className={`h-16 rounded-2xl text-2xl font-medium transition active:scale-95 disabled:opacity-50 ${
                dark ? "bg-white/10 hover:bg-white/15" : "bg-white shadow-sm ring-1 ring-line hover:bg-paper"
              }`}
            >
              {k}
            </button>
          ),
        )}
      </div>
      {onCancel && (
        <button type="button" onClick={onCancel} className={`mt-5 text-sm underline-offset-4 hover:underline ${dark ? "text-pearl/70" : "text-ink-soft"}`}>
          Cancel
        </button>
      )}
    </div>
  );
}
