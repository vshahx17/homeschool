"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Wordmark } from "@/components/Logo";
import { useAppState } from "@/lib/app-state";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";

/**
 * Family sign-in (parent's account). Email + password rather than a magic link,
 * because links opened from Mail on iPhone land in Safari, not the home-screen app.
 */
export default function Login() {
  const app = useAppState();
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured || (app.status !== "loading" && app.status !== "needs-auth")) router.replace("/");
  }, [app.status, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const auth = getSupabase().auth;
    const { data, error } =
      mode === "signin"
        ? await auth.signInWithPassword({ email, password })
        : await auth.signUp({ email, password });
    setBusy(false);
    if (error) return setMessage(error.message);
    if (mode === "signup" && !data.session) return setMessage("Check your email to confirm your account, then sign in.");
    await app.reload();
    router.replace("/");
  }

  return (
    <main className="pt-safe pb-safe flex min-h-dvh items-center justify-center bg-paper px-4">
      <div className="w-full max-w-sm">
        <Wordmark tone="light" />
        <form onSubmit={submit} className="mt-8 space-y-4 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-line">
          <h1 className="text-2xl font-semibold">{mode === "signin" ? "Family sign-in" : "Create family account"}</h1>
          <p className="text-sm text-ink-soft">One grown-up account per family. Sign in on the Mac and the iPhone to keep progress in sync.</p>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            className="w-full rounded-xl border border-line px-3 py-2.5 outline-none focus:border-accent"
          />
          <input
            type="password"
            required
            minLength={8}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (8+ characters)"
            className="w-full rounded-xl border border-line px-3 py-2.5 outline-none focus:border-accent"
          />
          {message && <p className="text-sm text-coral-island">{message}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-accent px-4 py-3 font-semibold text-white disabled:opacity-60">
            {busy ? "One moment…" : mode === "signin" ? "Sign in" : "Create account"}
          </button>
          <button type="button" onClick={() => setMode(mode === "signin" ? "signup" : "signin")} className="w-full text-sm text-accent">
            {mode === "signin" ? "New here? Create a family account" : "Already have an account? Sign in"}
          </button>
        </form>
      </div>
    </main>
  );
}
