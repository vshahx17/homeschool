import type { AvatarColor, Child } from "@/lib/types";

export const AVATAR_BG: Record<AvatarColor, string> = {
  amber: "bg-amber-island",
  coral: "bg-coral-island",
  teal: "bg-teal-island",
  violet: "bg-violet-island",
  sky: "bg-sky-island",
  lime: "bg-lime-island",
};

export const AVATAR_EMOJIS = ["🦊", "🐉", "🦉", "🚀", "🐙", "🦖", "🐢", "🦄", "🐼", "🌟"];
export const AVATAR_COLORS: AvatarColor[] = ["amber", "coral", "teal", "violet", "sky", "lime"];

export function Avatar({ child, size = "md" }: { child: Pick<Child, "name" | "avatar_config">; size?: "sm" | "md" | "lg" }) {
  const dims = size === "lg" ? "h-20 w-20 text-4xl" : size === "sm" ? "h-9 w-9 text-lg" : "h-12 w-12 text-2xl";
  const bg = AVATAR_BG[child.avatar_config.color ?? "violet"];
  return (
    <span
      className={`${dims} ${bg} inline-flex shrink-0 items-center justify-center rounded-full shadow-inner ring-2 ring-white/30`}
      aria-hidden
    >
      {child.avatar_config.emoji ?? child.name.slice(0, 1).toUpperCase()}
    </span>
  );
}
