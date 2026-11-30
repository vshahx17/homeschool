"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { LogoMark, Wordmark } from "@/components/Logo";
import { Splash } from "@/components/Splash";
import { Avatar } from "@/components/ui/Avatar";
import { PinPad } from "@/components/ui/PinPad";
import { useAppState } from "@/lib/app-state";
import { gradeLabel } from "@/lib/types";

const NAV = [
  { href: "/mission", label: "Today", icon: "☀️" },
  { href: "/mission/roadmap", label: "Roadmap", icon: "🧭" },
  { href: "/mission/diagnostic", label: "Diagnostic", icon: "🔬" },
  { href: "/mission/osce", label: "OSCE", icon: "🎯" },
  { href: "/mission/lumi", label: "Lumi", icon: "🫧" },
  { href: "/mission/family", label: "Family", icon: "👪" },
];

export function MissionShell({ children }: { children: React.ReactNode }) {
  const app = useAppState();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (app.status === "needs-auth" || app.status === "needs-family") router.replace("/");
  }, [app.status, router]);

  if (app.status !== "ready") return <Splash />;

  if (!app.parentUnlocked) {
    return (
      <main className="pt-safe pb-safe flex min-h-dvh flex-col items-center justify-center bg-paper px-4">
        <PinPad
          title="Mission Control"
          subtitle="Enter the Parent PIN"
          onCancel={() => router.push(app.activeChild ? "/quest" : "/")}
          onComplete={async (pin) => {
            const r = await app.unlockParent(pin);
            if (r === "locked") return "Too many tries. Wait 5 minutes.";
            return r === "wrong" ? "Incorrect PIN" : null;
          }}
        />
      </main>
    );
  }

  const toKidMode = () => {
    app.lockParent();
    router.push(app.activeChild ? "/quest" : "/");
  };

  return (
    <div className="flex min-h-dvh bg-paper" onPointerDown={app.touchParent}>
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-white px-4 py-5 md:flex">
        <Wordmark tone="light" />
        <p className="mt-1 pl-11 text-xs font-medium uppercase tracking-wider text-ink-soft">Mission Control</p>
        <nav className="mt-8 flex flex-col gap-1" aria-label="Mission Control">
          {NAV.map((n) => {
            const active = pathname === n.href;
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active ? "bg-accent/10 text-accent" : "text-ink-soft hover:bg-paper hover:text-ink"
                }`}
              >
                <span aria-hidden>{n.icon}</span>
                {n.label}
              </Link>
            );
          })}
        </nav>
        <button type="button" onClick={toKidMode} className="mt-auto rounded-xl bg-night-900 px-3 py-3 text-sm font-semibold text-pearl hover:bg-night-800">
          ✦ Switch to Kid Mode
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="pt-safe sticky top-0 z-20 border-b border-line bg-paper/90 px-4 pb-3 backdrop-blur md:px-8">
          <div className="mx-auto flex max-w-5xl items-center gap-3">
            <LogoMark className="h-9 w-9 shrink-0 md:hidden" />
            <label className="flex min-w-0 flex-1 items-center gap-2 md:flex-none">
              <span className="sr-only">Viewing child</span>
              {app.activeChild && <Avatar child={app.activeChild} size="sm" />}
              <select
                value={app.activeChild?.id ?? ""}
                onChange={(e) => app.selectChild(e.target.value || null)}
                className="min-w-0 flex-1 rounded-xl md:w-56 md:flex-none border border-line bg-white px-3 py-2 text-sm font-medium outline-none focus:border-accent"
              >
                <option value="" disabled>
                  Choose a child
                </option>
                {app.childProfiles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {gradeLabel(c.grade_level)}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" onClick={toKidMode} className="shrink-0 whitespace-nowrap rounded-xl bg-night-900 px-3 py-2 text-sm font-semibold text-pearl md:hidden" aria-label="Switch to Kid Mode">
              ✦ Kid
            </button>
            <span className="ml-auto hidden text-sm text-ink-soft md:block">{app.family?.name}</span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-6 md:px-8 md:pb-10">{children}</main>

        {/* Mobile tab bar */}
        <nav className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 pt-1.5 backdrop-blur md:hidden" aria-label="Mission Control">
          <ul className="flex justify-around">
            {NAV.map((n) => {
              const active = pathname === n.href;
              return (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex flex-col items-center px-2 py-1 text-[11px] font-medium ${active ? "text-accent" : "text-ink-soft"}`}
                  >
                    <span className="text-xl" aria-hidden>{n.icon}</span>
                    {n.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </div>
  );
}
