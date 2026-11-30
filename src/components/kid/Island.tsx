import type { AvatarColor } from "@/lib/types";

const FILL: Record<AvatarColor, [string, string]> = {
  amber: ["#f5a623", "#c97d0b"],
  coral: ["#ff6f61", "#d24a3e"],
  teal: ["#1fb5a6", "#138277"],
  violet: ["#8b6cf0", "#6247c4"],
  sky: ["#4aa8ff", "#2b7fd1"],
  lime: ["#8bd13f", "#5f9a20"],
};

/** Decorative island illustration; each subject gets a different landmark. */
export function Island({ color, landmark }: { color: AvatarColor; landmark: "peaks" | "reef" | "gear" | "compass" | "chip" }) {
  const [top, side] = FILL[color];
  return (
    <svg viewBox="0 0 200 150" className="h-full w-full drop-shadow-[0_12px_24px_rgba(0,0,0,0.35)]" aria-hidden>
      <ellipse cx="100" cy="120" rx="92" ry="22" fill="#4aa8ff" opacity="0.18" />
      <path d="M18 104 C 22 72, 60 58, 100 60 C 145 62, 182 74, 184 102 C 170 124, 40 128, 18 104 Z" fill={side} />
      <path d="M22 96 C 28 68, 62 54, 100 55 C 142 56, 176 68, 180 94 C 160 110, 44 114, 22 96 Z" fill={top} />
      <path d="M40 98 C 70 104, 130 104, 162 96" stroke="#fff6e0" strokeOpacity="0.5" strokeWidth="3" fill="none" strokeLinecap="round" />
      {landmark === "peaks" && (
        <g>
          <path d="M70 72 L92 30 L114 72 Z" fill="#fff6e0" />
          <path d="M98 74 L120 40 L142 74 Z" fill="#ffe6a8" />
          <path d="M86 42 L92 30 L98 42 Z" fill="#fff" />
        </g>
      )}
      {landmark === "reef" && (
        <g fill="#fff6e0">
          <rect x="82" y="38" width="36" height="30" rx="4" />
          <path d="M100 38 L100 68" stroke={side} strokeWidth="3" />
          <path d="M86 46 H96 M86 52 H96 M104 46 H114 M104 52 H114" stroke={side} strokeWidth="2" />
          <circle cx="70" cy="70" r="5" opacity="0.9" />
          <circle cx="132" cy="68" r="4" opacity="0.9" />
        </g>
      )}
      {landmark === "gear" && (
        <g transform="translate(100 52)">
          <circle r="20" fill="#fff6e0" />
          {Array.from({ length: 8 }).map((_, i) => (
            <rect key={i} x="-4" y="-27" width="8" height="10" rx="2" fill="#fff6e0" transform={`rotate(${i * 45})`} />
          ))}
          <circle r="8" fill={top} />
        </g>
      )}
      {landmark === "compass" && (
        <g transform="translate(100 50)">
          <circle r="21" fill="#fff6e0" />
          <path d="M0 -17 L6 0 L0 17 L-6 0 Z" fill={side} />
          <path d="M0 -17 L6 0 L-6 0 Z" fill="#ff6f61" />
        </g>
      )}
      {landmark === "chip" && (
        <g transform="translate(100 50)">
          {[-12, -4, 4, 12].map((d) => (
            <g key={d} fill="#fff6e0">
              <rect x={d - 2} y="-26" width="4" height="8" rx="1" />
              <rect x={d - 2} y="18" width="4" height="8" rx="1" />
              <rect x="-26" y={d - 2} width="8" height="4" rx="1" />
              <rect x="18" y={d - 2} width="8" height="4" rx="1" />
            </g>
          ))}
          <rect x="-19" y="-19" width="38" height="38" rx="6" fill="#fff6e0" />
          <rect x="-10" y="-10" width="20" height="20" rx="3" fill={top} />
        </g>
      )}
    </svg>
  );
}
