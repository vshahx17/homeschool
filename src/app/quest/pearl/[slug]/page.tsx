"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ItemPlayer, Rich } from "@/components/kid/ItemPlayer";
import { LumiOrb } from "@/components/kid/LumiChat";
import { SmileyScale } from "@/components/kid/SmileyScale";
import type { AvItem } from "@/lib/curriculum/types";
import { answerText, attemptText, buildLesson, lessonScore, type Attempt, type LessonStep } from "@/lib/learning/lesson";
import { useLearning } from "@/lib/learning/use-learning";
import { speak, useLumi } from "@/lib/lumi/use-lumi";

const COACH_LABEL = { say: "Lumi says", do: "Your turn to build", ask: "Think about it" } as const;

/** Lumi's guided lesson for one Pearl, spoken to the child. */
export default function PearlLesson() {
  const { slug } = useParams<{ slug: string }>();
  const review = useSearchParams().get("review") === "1";
  const router = useRouter();
  const L = useLearning();
  const lumi = useLumi();

  const found = useMemo(() => {
    for (const s of L.subjects) for (const c of s.chapters) for (const p of c.pearls) if (p.slug === slug) return { subject: s.subject, chapter: c, pearl: p };
    return null;
  }, [L.subjects, slug]);
  const steps = useMemo(() => (found ? buildLesson(found.pearl, { review }) : []), [found, review]);

  const [at, setAt] = useState(0);
  const [results, setResults] = useState<(0 | 0.5 | 1)[]>([]);
  const [saved, setSaved] = useState(false);

  if (!found) {
    return (
      <div className="py-16 text-center">
        <p className="text-lg">I couldn&apos;t find that Pearl.</p>
        <Link href="/quest" className="mt-4 inline-block text-glow underline">
          Back to the map
        </Link>
      </div>
    );
  }

  const { pearl, chapter, subject } = found;
  const step = steps[at];
  const next = () => setAt((i) => Math.min(i + 1, steps.length - 1));
  const say = (text: string) => lumi.settings.readAloud && speak(text.replace(/\*\*/g, ""));

  const finish = async (mood: 1 | 2 | 3 | 4 | 5) => {
    if (saved) return;
    setSaved(true);
    await L.recordPearl({ slug: pearl.slug, subject, score: lessonScore(results), mood, isReview: review }).catch(() => {});
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center gap-3">
        <Link href="/quest" className="rounded-full px-3 py-1 text-sm ring-1 ring-white/20" aria-label="Back to the map">
          ←
        </Link>
        <div className="min-w-0">
          <p className="truncate text-xs uppercase tracking-wider text-glow">{chapter.title}</p>
          <h1 className="truncate font-display text-2xl font-semibold">{pearl.title}</h1>
        </div>
      </div>
      <div className="mb-5 h-2 overflow-hidden rounded-full bg-white/10" aria-label={`Step ${at + 1} of ${steps.length}`}>
        <motion.div className="h-full bg-glow" animate={{ width: `${((at + 1) / steps.length) * 100}%` }} />
      </div>

      <AnimatePresence mode="wait">
        <motion.section key={at} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} className="rounded-3xl bg-white/5 p-5 ring-1 ring-white/10 sm:p-7">
          <StepView
            step={step}
            pearlTitle={pearl.title}
            bigIdea={pearl.spark.concept}
            pearlSlug={pearl.slug}
            say={say}
            onNext={next}
            onResult={(r) => {
              setResults((rs) => [...rs, r]);
            }}
            onFeel={async (m) => {
              await finish(m);
            }}
            done={saved}
            score={lessonScore(results)}
            onExit={() => router.push("/quest")}
          />
        </motion.section>
      </AnimatePresence>
    </div>
  );
}

function LumiSays({ text, say, children }: { text: string; say: (t: string) => void; children?: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <LumiOrb size={40} />
      <div className="min-w-0 flex-1">
        <p className="text-[18px] leading-relaxed">
          <Rich text={text} />
          <button type="button" onClick={() => say(text)} className="ml-2 align-middle text-base" aria-label="Read aloud">
            🔊
          </button>
        </p>
        {children}
      </div>
    </div>
  );
}

const NextButton = ({ onClick, label = "Next" }: { onClick: () => void; label?: string }) => (
  <button type="button" onClick={onClick} className="mt-6 h-12 rounded-full bg-glow px-6 font-display text-lg font-semibold text-night-950">
    {label} →
  </button>
);

function StepView(props: {
  step: LessonStep;
  pearlTitle: string;
  bigIdea: string;
  pearlSlug: string;
  say: (t: string) => void;
  onNext: () => void;
  onResult: (r: 0 | 0.5 | 1) => void;
  onFeel: (m: 1 | 2 | 3 | 4 | 5) => void;
  done: boolean;
  score: number;
  onExit: () => void;
}) {
  const { step, say, onNext } = props;
  switch (step.type) {
    case "wonder":
      return (
        <>
          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-glow">Wonder</p>
          <LumiSays text={step.text} say={say}>
            <p className="mt-3 text-pearl/70">What do you think? Make a guess out loud. Guesses are how scientists start!</p>
          </LumiSays>
          <NextButton onClick={onNext} label="I have a guess" />
        </>
      );
    case "coach":
      return (
        <>
          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-glow">{COACH_LABEL[step.step.kind]}</p>
          <LumiSays text={step.step.text} say={say}>
            {step.step.kind === "do" && <p className="mt-3 rounded-2xl bg-teal-island/15 p-3 text-sm">🧱 Do it for real with things around you. Ask a grown-up to help find them.</p>}
            {step.step.kind === "ask" && <p className="mt-3 rounded-2xl bg-violet-island/15 p-3 text-sm">💭 Say your answer out loud before you go on.</p>}
          </LumiSays>
          <NextButton onClick={onNext} label={step.step.kind === "do" ? "I did it" : step.step.kind === "ask" ? "I said it" : "Got it"} />
        </>
      );
    case "learn":
      return (
        <>
          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-glow">The big idea</p>
          <LumiSays text={step.text} say={say} />
          {step.hands && <p className="mt-4 rounded-2xl bg-teal-island/15 p-3 text-sm">🧱 With your grown-up: {step.hands}</p>}
          {step.picture && <p className="mt-2 rounded-2xl bg-sky-island/15 p-3 text-sm">✏️ Then draw it: {step.picture}</p>}
          <NextButton onClick={onNext} />
        </>
      );
    case "watch":
      return <Watch item={step.item} say={say} onNext={onNext} />;
    case "together":
    case "solo":
      return <Practice key={step.type + JSON.stringify(step.item.prompt)} {...props} item={step.item} together={step.type === "together"} label={step.type === "together" ? "Let's try one together" : `On your own · ${step.n} of ${step.of}`} />;
    case "sayback":
      return (
        <>
          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-glow">Teach it back</p>
          <LumiSays text={step.prompt} say={say}>
            <p className="mt-3 text-pearl/70">When you can explain it, you really own it. Say it to your grown-up, a toy, or the mirror!</p>
          </LumiSays>
          <NextButton onClick={onNext} label="I explained it" />
        </>
      );
    case "feel":
      return props.done ? (
        <div className="text-center">
          <p className="text-5xl">🫧✨</p>
          <h2 className="mt-3 font-display text-3xl font-semibold">Pearl complete!</h2>
          <p className="mt-2 text-pearl/80">{props.score >= 75 ? "You worked that out beautifully." : "You kept going when it was tricky. That's how brains grow!"}</p>
          <NextButton onClick={props.onExit} label="Back to the map" />
        </div>
      ) : (
        <SmileyScale prompt="How did this Pearl feel?" onRate={(r) => props.onFeel(r)} size="lg" />
      );
  }
}

function Watch({ item, say, onNext }: { item: AvItem; say: (t: string) => void; onNext: () => void }) {
  const [shown, setShown] = useState(false);
  const explain = "explain" in item ? item.explain : "";
  return (
    <>
      <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-glow">Watch me first</p>
      <LumiSays text="I'll do this one and think out loud. You watch how I solve it." say={say} />
      <div className="mt-5">
        <ItemPlayer item={item} onSubmit={() => {}} locked reveal={shown} />
      </div>
      {shown ? (
        <>
          <div className="mt-4">
            <LumiSays text={`Here's how I thought about it: ${explain} So the answer is ${answerText(item)}.`} say={say} />
          </div>
          <NextButton onClick={onNext} label="Now let's do one together" />
        </>
      ) : (
        <NextButton onClick={() => setShown(true)} label="Show me how" />
      )}
    </>
  );
}

function Practice(props: { item: AvItem; together: boolean; label: string; pearlTitle: string; bigIdea: string; pearlSlug: string; say: (t: string) => void; onNext: () => void; onResult: (r: 0 | 0.5 | 1) => void }) {
  const { item, together, say } = props;
  const lumi = useLumi();
  const [tries, setTries] = useState(0);
  const [outcome, setOutcome] = useState<null | "right" | "shown">(null);
  const [last, setLast] = useState<Attempt | null>(null);
  const [coachText, setCoachText] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const hint = "hint" in item && item.hint ? item.hint : null;
  const explain = "explain" in item ? item.explain : "";

  const onSubmit = (a: Attempt, correct: boolean) => {
    if (outcome) return;
    setLast(a);
    if (correct) {
      setOutcome("right");
      props.onResult(tries === 0 ? 1 : 0.5);
      say(tries === 0 ? "Yes! You got it." : "Yes! You figured it out.");
    } else if (tries === 0) {
      setTries(1);
      say(hint ? `Not quite. Here's a clue: ${hint}` : "Not quite. Look again. What does the big idea tell you?");
    } else {
      setOutcome("shown");
      props.onResult(0);
    }
  };

  const askLumi = async () => {
    setAsking(true);
    setCoachText("");
    const answer = await lumi.ask({
      mode: "coach",
      pearlSlug: props.pearlSlug,
      turns: [{ role: "child", text: last ? "I tried, but I'm stuck. Can you help me think about it?" : "I'm not sure how to start. Can you help me think?" }],
      coach: {
        pearlTitle: props.pearlTitle,
        bigIdea: props.bigIdea.replace(/\*\*/g, ""),
        question: item.prompt,
        answer: answerText(item),
        hint: hint ?? undefined,
        attempt: last ? attemptText(item, last) : undefined,
      },
      onText: setCoachText,
    });
    setCoachText(answer.text);
    setAsking(false);
    say(answer.text);
  };

  return (
    <>
      <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-glow">{props.label}</p>
      {together && tries === 0 && !outcome && <LumiSays text="Your turn, and I'm right here with you. If you get stuck, I'll give you a clue." say={say} />}
      <div className="mt-4">
        <ItemPlayer item={item} onSubmit={onSubmit} locked={outcome !== null} reveal={outcome === "shown"} />
      </div>

      {tries === 1 && !outcome && (
        <div className="mt-4 rounded-2xl bg-glow/10 p-3">
          <LumiSays text={hint ? `Not quite. Here's a clue: ${hint}` : "Not quite. Look again. What does the big idea tell you?"} say={say} />
        </div>
      )}

      {!outcome && lumi.canCoach && (together || tries > 0) && (
        <button type="button" disabled={asking} onClick={askLumi} className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 py-1.5 pl-1.5 pr-4 text-sm ring-1 ring-glow/40">
          <LumiOrb size={24} thinking={asking} /> {asking ? "Lumi is thinking…" : "Help me think, Lumi"}
        </button>
      )}
      {coachText !== null && coachText !== "" && !outcome && (
        <div className="mt-3 rounded-2xl bg-white/5 p-3">
          <LumiSays text={coachText} say={say} />
        </div>
      )}

      {outcome === "right" && (
        <div className="mt-4 rounded-2xl bg-teal-island/20 p-3">
          <LumiSays text={`${tries === 0 ? "Yes! You got it." : "Yes! You figured it out."} ${explain}`} say={say} />
        </div>
      )}
      {outcome === "shown" && (
        <div className="mt-4 rounded-2xl bg-white/10 p-3">
          <LumiSays text={`Let's look at it together. ${explain} The answer is ${answerText(item)}. Tricky ones help your brain grow!`} say={say} />
        </div>
      )}
      {outcome && <NextButton onClick={props.onNext} />}
    </>
  );
}
