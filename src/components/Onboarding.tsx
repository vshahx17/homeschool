"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChildForm } from "@/components/ChildForm";
import { Wordmark } from "@/components/Logo";
import { PinPad } from "@/components/ui/PinPad";
import { useAppState } from "@/lib/app-state";

type Step = "family" | "pin" | "confirm" | "child";

/** First run: family name → create Parent PIN → confirm PIN → first child. */
export function Onboarding() {
  const app = useAppState();
  const router = useRouter();
  const [step, setStep] = useState<Step>(app.family ? "child" : "family");
  const [familyName, setFamilyName] = useState("");
  const [pin, setPin] = useState("");

  return (
    <main className="pt-safe pb-safe flex min-h-dvh flex-col items-center bg-paper px-4">
      <div className="w-full max-w-md py-8">
        <Wordmark tone="light" />
        <div className="mt-8 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-line">
          {step === "family" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (familyName.trim()) setStep("pin");
              }}
              className="space-y-5"
            >
              <div>
                <p className="text-sm font-medium uppercase tracking-wide text-accent">Step 1 of 3</p>
                <h1 className="mt-1 text-2xl font-semibold">Welcome to Mission Control</h1>
                <p className="mt-2 text-ink-soft">
                  Let&apos;s set up your family. You can add each child&apos;s profile next, and more siblings any time.
                </p>
              </div>
              <label className="block">
                <span className="text-sm font-medium text-ink-soft">Family name</span>
                <input
                  autoFocus
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  maxLength={80}
                  placeholder="e.g. The Shah Family"
                  className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-lg outline-none focus:border-accent"
                />
              </label>
              <button className="w-full rounded-xl bg-accent px-4 py-3 font-semibold text-white">Continue</button>
            </form>
          )}

          {step === "pin" && (
            <>
              <p className="mb-4 text-center text-sm font-medium uppercase tracking-wide text-accent">Step 2 of 3</p>
              <PinPad
                title="Create a Parent PIN"
                subtitle="4 digits. Kids need it to open Mission Control."
                onComplete={async (p) => {
                  setPin(p);
                  setStep("confirm");
                  return null;
                }}
                onCancel={() => setStep("family")}
              />
            </>
          )}

          {step === "confirm" && (
            <>
              <p className="mb-4 text-center text-sm font-medium uppercase tracking-wide text-accent">Step 2 of 3</p>
              <PinPad
                title="Type it once more"
                onComplete={async (p) => {
                  if (p !== pin) return "Those didn't match. Try again.";
                  try {
                    await app.createFamily(familyName.trim(), p);
                    setStep("child");
                    return null;
                  } catch (e) {
                    return e instanceof Error ? e.message : "Could not save";
                  }
                }}
                onCancel={() => setStep("pin")}
              />
            </>
          )}

          {step === "child" && (
            <div className="space-y-5">
              <div>
                <p className="text-sm font-medium uppercase tracking-wide text-accent">Step 3 of 3</p>
                <h1 className="mt-1 text-2xl font-semibold">Add your first explorer</h1>
                <p className="mt-2 text-ink-soft">Grade level decides which chapters they see, so a younger sibling gets their own path.</p>
              </div>
              <ChildForm
                submitLabel="Add explorer"
                onSubmit={async (input) => {
                  const child = await app.saveChild(input);
                  app.selectChild(child.id);
                  router.push("/");
                }}
              />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
