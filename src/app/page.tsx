"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Wordmark } from "@/components/Logo";
import { Onboarding } from "@/components/Onboarding";
import { ProfileSelect } from "@/components/ProfileSelect";
import { Splash } from "@/components/Splash";
import { useAppState } from "@/lib/app-state";

export default function Welcome() {
  const app = useAppState();
  const router = useRouter();

  useEffect(() => {
    if (app.status === "needs-auth") router.replace("/login");
  }, [app.status, router]);

  if (app.status === "loading" || app.status === "needs-auth") return <Splash />;
  if (app.status === "error") return <Splash message={`Something went wrong: ${app.error}`} />;
  if (app.status === "needs-family" || app.childProfiles.length === 0) return <Onboarding />;

  return (
    <main className="kid-sky pt-safe pb-safe flex min-h-dvh flex-col px-4 text-pearl">
      <header className="mx-auto flex w-full max-w-lg items-center justify-between py-2">
        <Wordmark />
        {app.backend === "local" && (
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-pearl/70" title="Profiles are saved on this device until Supabase is connected">
            On this device
          </span>
        )}
      </header>

      <section className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-8 py-10">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="text-center">
          <motion.div
            className="mx-auto mb-6 h-24 w-24 rounded-full bg-[radial-gradient(circle_at_35%_30%,#fffdf6,#ffe6a8_55%,#f5a623)] shadow-[0_0_60px_#ffd66b66]"
            animate={{ y: [0, -8, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            aria-hidden
          />
          <h1 className="font-display text-4xl font-semibold sm:text-5xl">Who&apos;s exploring today?</h1>
          <p className="mt-3 text-pearl/70">Pick your profile to open your Quest Hub.</p>
        </motion.div>

        <ProfileSelect profiles={app.childProfiles} value={app.activeChild?.id ?? null} onChange={app.selectChild} />

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          disabled={!app.activeChild}
          onClick={() => router.push("/quest")}
          className="rounded-3xl bg-glow px-6 py-5 font-display text-2xl font-semibold text-night-950 shadow-[0_10px_40px_#ffd66b44] transition disabled:opacity-40 disabled:shadow-none"
        >
          {app.activeChild ? `Start ${app.activeChild.name}'s quest` : "Start quest"}
        </motion.button>
      </section>

      <footer className="mx-auto w-full max-w-lg pb-2 text-center">
        <Link href="/mission" className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm text-pearl/70 ring-1 ring-white/15 hover:bg-white/10">
          <span aria-hidden>🔒</span> Grown-ups: Mission Control
        </Link>
      </footer>
    </main>
  );
}
