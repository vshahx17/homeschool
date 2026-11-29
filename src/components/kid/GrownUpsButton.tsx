"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { PinPad } from "@/components/ui/PinPad";
import { useAppState } from "@/lib/app-state";

/** Kid → Parent switch. Always asks for the PIN, even if Parent Mode was recently unlocked. */
export function GrownUpsButton() {
  const app = useAppState();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white/10 px-3 text-sm text-pearl/80 ring-1 ring-white/15 hover:bg-white/15"
      >
        <span aria-hidden>🔒</span>
        <span className="hidden sm:inline">Grown-ups</span>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} tone="dark">
        <PinPad
          tone="dark"
          title="Mission Control"
          subtitle="Grown-ups only. Enter the Parent PIN."
          onCancel={() => setOpen(false)}
          onComplete={async (pin) => {
            const r = await app.unlockParent(pin);
            if (r === "locked") return "Too many tries. Wait a few minutes.";
            if (r === "wrong") return "That's not it.";
            setOpen(false);
            router.push("/mission");
            return null;
          }}
        />
      </Modal>
    </>
  );
}
