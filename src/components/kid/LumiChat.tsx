"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { LIMITS, type LumiTurn } from "@/lib/lumi/safety";
import { speak, stopSpeaking, useLumi } from "@/lib/lumi/use-lumi";

const STARTERS = ["Why is the sky blue?", "How do volcanoes work?", "What's the biggest number?", "How do computers think?"];

export function LumiOrb({ size = 40, thinking = false }: { size?: number; thinking?: boolean }) {
  return (
    <motion.span
      aria-hidden
      className="inline-block shrink-0 rounded-full bg-[radial-gradient(circle_at_35%_30%,#fffdf6,#ffe6a8_55%,#c9a35a)] shadow-[0_0_18px_#ffd66b]"
      style={{ width: size, height: size }}
      animate={thinking ? { scale: [1, 1.12, 1], opacity: [1, 0.75, 1] } : { scale: 1 }}
      transition={thinking ? { duration: 1.2, repeat: Infinity } : undefined}
    />
  );
}

type SpeechRec = { start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; lang: string; interimResults: boolean };

function speechRecognition(): SpeechRec | null {
  if (typeof window === "undefined") return null;
  const W = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  const C = W.SpeechRecognition ?? W.webkitSpeechRecognition;
  return C ? new C() : null;
}

/** "Ask Lumi": the child's curiosity chat. Shown only when a parent has turned it on. */
export function LumiChat() {
  const lumi = useLumi();
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<LumiTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => end.current?.scrollIntoView({ behavior: "smooth" }), [turns]);
  useEffect(() => {
    if (!open) stopSpeaking();
  }, [open]);

  if (!lumi.loaded || !lumi.canAsk) return null;

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    const next: LumiTurn[] = [...turns, { role: "child", text: q }];
    setTurns([...next, { role: "lumi", text: "" }]);
    setDraft("");
    setBusy(true);
    const answer = await lumi.ask({
      mode: "curious",
      turns: next,
      onText: (soFar) => setTurns([...next, { role: "lumi", text: soFar }]),
    });
    setTurns([...next, { role: "lumi", text: answer.text }]);
    setBusy(false);
    if (lumi.settings.readAloud) speak(answer.text);
  };

  const listen = () => {
    const rec = speechRecognition();
    if (!rec) return;
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.onresult = (e) => setDraft(e.results[0][0].transcript);
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  };

  return (
    <>
      <motion.button
        type="button"
        onClick={() => setOpen(true)}
        whileTap={{ scale: 0.94 }}
        className="fixed bottom-24 right-4 z-40 flex items-center gap-2 rounded-full bg-night-800/95 py-2 pl-2 pr-4 font-display font-semibold text-glow shadow-lg ring-1 ring-glow/40"
      >
        <LumiOrb size={32} /> Ask Lumi
      </motion.button>

      <Modal open={open} onClose={() => setOpen(false)} tone="dark">
        <div className="flex items-center gap-3">
          <LumiOrb size={44} thinking={busy} />
          <div>
            <h2 className="font-display text-2xl font-semibold">Ask Lumi</h2>
            <p className="text-sm text-pearl/70">I love questions! Ask me anything you wonder about.</p>
          </div>
        </div>
        <p className="mt-3 rounded-2xl bg-white/5 p-3 text-xs text-pearl/70">
          I&apos;m a computer helper, not a person. Keep your name, address and school private. Your grown-up can see what we talk about.
        </p>

        <div className="mt-4 max-h-[45dvh] space-y-3 overflow-y-auto pr-1">
          {turns.length === 0 && (
            <div className="flex flex-wrap gap-2">
              {STARTERS.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} className="rounded-full bg-white/10 px-3 py-1.5 text-sm ring-1 ring-white/15 hover:bg-white/15">
                  {s}
                </button>
              ))}
            </div>
          )}
          <AnimatePresence initial={false}>
            {turns.map((t, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-[15px] leading-relaxed ${
                  t.role === "child" ? "ml-auto bg-glow/20 text-pearl" : "bg-white/10"
                }`}
              >
                {t.text || <span className="text-pearl/60">Lumi is thinking…</span>}
                {t.role === "lumi" && t.text && !busy && (
                  <button type="button" onClick={() => speak(t.text)} className="ml-2 align-middle text-sm" aria-label="Read aloud">
                    🔊
                  </button>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
          <div ref={end} />
        </div>

        <form
          className="mt-4 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, LIMITS.maxChars))}
            placeholder="I wonder…"
            className="h-12 min-w-0 flex-1 rounded-full bg-white/10 px-4 text-pearl placeholder:text-pearl/40 outline-none ring-1 ring-white/15 focus:ring-glow"
            aria-label="Your question"
          />
          {speechRecognition() && (
            <button type="button" onClick={listen} aria-label="Talk" className={`grid h-12 w-12 place-items-center rounded-full ring-1 ring-white/15 ${listening ? "bg-coral-island" : "bg-white/10"}`}>
              🎤
            </button>
          )}
          <button type="submit" disabled={busy || !draft.trim()} className="h-12 rounded-full bg-glow px-4 font-display font-semibold text-night-950 disabled:opacity-40">
            Ask
          </button>
        </form>
      </Modal>
    </>
  );
}
