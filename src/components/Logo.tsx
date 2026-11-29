export function LogoMark({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <radialGradient id="lq-pearl" cx="38%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#fffdf6" />
          <stop offset="55%" stopColor="#ffe6a8" />
          <stop offset="100%" stopColor="#f5a623" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="#1b2550" />
      <circle cx="32" cy="34" r="15" fill="url(#lq-pearl)" />
      <path d="M32 6 L34.5 13 L32 11.5 L29.5 13 Z" fill="#ffd66b" />
      <circle cx="49" cy="17" r="2" fill="#ffd66b" />
      <circle cx="14" cy="22" r="1.4" fill="#fff6e0" />
      <circle cx="51" cy="46" r="1.2" fill="#fff6e0" />
    </svg>
  );
}

export function Wordmark({ tone = "dark" }: { tone?: "dark" | "light" }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark className="h-9 w-9" />
      <span className={`font-display text-xl font-semibold tracking-tight ${tone === "dark" ? "text-pearl" : "text-ink"}`}>
        Luminary <span className={tone === "dark" ? "text-glow" : "text-amber-island"}>Quest</span>
      </span>
    </span>
  );
}
