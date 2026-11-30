"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { GrownUpsButton } from "@/components/kid/GrownUpsButton";
import { LumiChat } from "@/components/kid/LumiChat";
import { Splash } from "@/components/Splash";
import { Avatar } from "@/components/ui/Avatar";
import { useAppState } from "@/lib/app-state";

const TABS = [
  { href: "/quest", label: "World Map", icon: "🗺️" },
  { href: "/quest/journal", label: "Journal", icon: "📓" },
  { href: "/quest/badges", label: "Badges", icon: "🏅" },
];

export function QuestShell({ children }: { children: React.ReactNode }) {
  const app = useAppState();
  const router = useRouter();
  const pathname = usePathname();

  // Entering Kid Mode always re-locks Parent Mode.
  const { lockParent } = app;
  useEffect(() => lockParent(), [lockParent]);

  useEffect(() => {
    if (app.status === "ready" && !app.activeChild) router.replace("/");
    if (app.status === "needs-auth" || app.status === "needs-family") router.replace("/");
  }, [app.status, app.activeChild, router]);

  const child = app.activeChild;
  if (!child) return <Splash />;

  return (
    <div className="kid-sky flex min-h-dvh flex-col text-pearl">
      <header className="pt-safe sticky top-0 z-30 bg-night-950/70 px-4 pb-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          <Link href="/" className="flex min-w-0 items-center gap-3 rounded-full pr-3 hover:bg-white/5" title="Switch explorer">
            <Avatar child={child} size="sm" />
            <span className="truncate font-display text-lg font-semibold">{child.name}</span>
          </Link>
          <motion.span
            key={child.xp_points}
            initial={{ scale: 0.8 }}
            animate={{ scale: 1 }}
            className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-full bg-glow/15 px-3 font-display font-semibold text-glow ring-1 ring-glow/30"
          >
            <span aria-hidden>✦</span> {child.xp_points} XP
          </motion.span>
          <GrownUpsButton />
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-4">{children}</main>
      <LumiChat />

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 bg-night-950/85 px-4 pt-2 backdrop-blur-md" aria-label="Quest Hub">
        <ul className="mx-auto flex max-w-md justify-around">
          {TABS.map((t) => {
            const active = pathname === t.href;
            return (
              <li key={t.href}>
                <Link
                  href={t.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex min-w-20 flex-col items-center gap-0.5 rounded-2xl px-3 py-1.5 font-display text-xs transition ${
                    active ? "text-glow" : "text-pearl/60 hover:text-pearl"
                  }`}
                >
                  <span className="text-2xl" aria-hidden>{t.icon}</span>
                  {t.label}
                  {active && <motion.span layoutId="kid-tab" className="absolute -top-2 h-1 w-8 rounded-full bg-glow" />}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
