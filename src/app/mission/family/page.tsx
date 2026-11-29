"use client";

import { useState } from "react";
import { ChildForm } from "@/components/ChildForm";
import { Card, PageTitle } from "@/components/parent/Card";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { PinPad } from "@/components/ui/PinPad";
import { useAppState } from "@/lib/app-state";
import { gradeLabel, type Child } from "@/lib/types";

export default function Family() {
  const app = useAppState();
  const [editing, setEditing] = useState<Child | "new" | null>(null);
  const [pinStep, setPinStep] = useState<"current" | "new" | null>(null);
  const [currentPin, setCurrentPin] = useState("");
  const [pinDone, setPinDone] = useState(false);

  return (
    <>
      <PageTitle title="Family" subtitle={app.family?.name} />
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <Card
          title="Explorers"
          aside={
            <button type="button" onClick={() => setEditing("new")} className="rounded-xl bg-accent px-3 py-2 text-sm font-semibold text-white">
              + Add child
            </button>
          }
        >
          <ul className="divide-y divide-line">
            {app.childProfiles.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-3">
                <Avatar child={c} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-sm text-ink-soft">
                    Age {c.age} · {gradeLabel(c.grade_level)} · {c.xp_points} XP
                  </p>
                </div>
                <button type="button" onClick={() => setEditing(c)} className="rounded-lg px-3 py-1.5 text-sm font-medium text-accent hover:bg-paper">
                  Edit
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <div className="space-y-5">
          <Card title="Parent PIN">
            <p className="text-sm text-ink-soft">Needed to leave Kid Mode. Locks for 5 minutes after 5 wrong tries, and re-locks after 15 idle minutes.</p>
            {pinDone && <p className="mt-2 text-sm text-teal-island">PIN updated.</p>}
            <button type="button" onClick={() => { setPinDone(false); setPinStep("current"); }} className="mt-3 rounded-xl px-3 py-2 text-sm font-medium ring-1 ring-line hover:bg-paper">
              Change PIN
            </button>
          </Card>
          <Card title="Sync">
            {app.backend === "supabase" ? (
              <>
                <p className="text-sm text-ink-soft">Synced through Supabase as {app.session?.user.email}.</p>
                <button type="button" onClick={() => void app.signOut()} className="mt-3 rounded-xl px-3 py-2 text-sm font-medium ring-1 ring-line hover:bg-paper">
                  Sign out
                </button>
              </>
            ) : (
              <p className="text-sm text-ink-soft">
                Saved on this device only. Once Supabase is connected, profiles and progress sync between the Mac and the iPhone.
              </p>
            )}
          </Card>
        </div>
      </div>

      <Modal open={editing !== null} onClose={() => setEditing(null)}>
        {editing && (
          <>
            <h2 className="mb-5 text-xl font-semibold">{editing === "new" ? "Add a child" : `Edit ${editing.name}`}</h2>
            <ChildForm
              key={editing === "new" ? "new" : editing.id}
              initial={editing === "new" ? undefined : editing}
              submitLabel={editing === "new" ? "Add child" : "Save"}
              onCancel={() => setEditing(null)}
              onSubmit={async (input) => {
                await app.saveChild(input);
                setEditing(null);
              }}
            />
            {editing !== "new" && app.childProfiles.length > 1 && (
              <button
                type="button"
                onClick={async () => {
                  await app.removeChild(editing.id);
                  setEditing(null);
                }}
                className="mt-4 w-full text-center text-sm text-coral-island"
              >
                Remove {editing.name}
              </button>
            )}
          </>
        )}
      </Modal>

      <Modal open={pinStep !== null} onClose={() => setPinStep(null)}>
        {pinStep === "current" && (
          <PinPad
            key="current"
            title="Current PIN"
            onCancel={() => setPinStep(null)}
            onComplete={async (p) => {
              const r = await app.unlockParent(p);
              if (r !== "ok") return r === "locked" ? "Too many tries. Wait 5 minutes." : "Incorrect PIN";
              setCurrentPin(p);
              setPinStep("new");
              return null;
            }}
          />
        )}
        {pinStep === "new" && (
          <PinPad
            key="new"
            title="New PIN"
            onCancel={() => setPinStep(null)}
            onComplete={async (p) => {
              try {
                await app.changePin(currentPin, p);
                setPinStep(null);
                setPinDone(true);
                return null;
              } catch (e) {
                return e instanceof Error ? e.message : "Could not change PIN";
              }
            }}
          />
        )}
      </Modal>
    </>
  );
}
