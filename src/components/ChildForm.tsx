"use client";

import { useState } from "react";
import { Avatar, AVATAR_BG, AVATAR_COLORS, AVATAR_EMOJIS } from "@/components/ui/Avatar";
import { GRADE_LEVELS, type Child, type ChildInput, type GradeCode } from "@/lib/types";

export function ChildForm({
  initial,
  submitLabel = "Save explorer",
  onSubmit,
  onCancel,
}: {
  initial?: Child;
  submitLabel?: string;
  onSubmit: (input: ChildInput) => Promise<void>;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [age, setAge] = useState<number>(initial?.age ?? 7);
  const [grade, setGrade] = useState<GradeCode>(initial?.grade_level ?? "2");
  const [emoji, setEmoji] = useState(initial?.avatar_config.emoji ?? AVATAR_EMOJIS[0]);
  const [color, setColor] = useState(initial?.avatar_config.color ?? "violet");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return setError("Add a name");
        setBusy(true);
        setError(null);
        try {
          await onSubmit({ id: initial?.id, name, age, grade_level: grade, avatar_config: { emoji, color } });
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not save");
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="flex items-center gap-4">
        <Avatar child={{ name: name || "?", avatar_config: { emoji, color } }} size="lg" />
        <label className="flex-1">
          <span className="text-sm font-medium text-ink-soft">Name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            autoComplete="off"
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-lg outline-none focus:border-accent"
            placeholder="First name"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="text-sm font-medium text-ink-soft">Age</span>
          <input
            type="number"
            inputMode="numeric"
            min={2}
            max={18}
            value={age}
            onChange={(e) => setAge(Number(e.target.value))}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-lg outline-none focus:border-accent"
          />
        </label>
        <label>
          <span className="text-sm font-medium text-ink-soft">Grade level</span>
          <select
            value={grade}
            onChange={(e) => setGrade(e.target.value as GradeCode)}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-3 text-base outline-none focus:border-accent"
          >
            {GRADE_LEVELS.map((g) => (
              <option key={g.code} value={g.code}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-ink-soft">Avatar</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {AVATAR_EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setEmoji(e)}
              aria-pressed={emoji === e}
              className={`h-11 w-11 rounded-xl text-2xl transition ${emoji === e ? "bg-white ring-2 ring-accent" : "bg-white/60 ring-1 ring-line"}`}
            >
              {e}
            </button>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          {AVATAR_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={c}
              aria-pressed={color === c}
              className={`h-8 w-8 rounded-full ${AVATAR_BG[c]} ${color === c ? "ring-2 ring-ink ring-offset-2" : ""}`}
            />
          ))}
        </div>
      </fieldset>

      {error && <p className="text-sm text-coral-island">{error}</p>}

      <div className="flex gap-3">
        {onCancel && (
          <button type="button" onClick={onCancel} className="flex-1 rounded-xl px-4 py-3 font-medium text-ink-soft ring-1 ring-line">
            Cancel
          </button>
        )}
        <button type="submit" disabled={busy} className="flex-1 rounded-xl bg-accent px-4 py-3 font-semibold text-white disabled:opacity-60">
          {busy ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
