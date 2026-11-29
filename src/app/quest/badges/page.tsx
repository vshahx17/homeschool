const BADGES = [
  { icon: "🦪", title: "First Pearl", hint: "Finish your very first Pearl." },
  { icon: "🔁", title: "Try-Again Hero", hint: "Come back to a tricky Pearl and try again." },
  { icon: "⚙️", title: "Master Engineer", hint: "Complete a Science OSCE station." },
  { icon: "🎙️", title: "Silver Tongue", hint: "Explain your thinking out loud." },
  { icon: "🔀", title: "Strategy Switcher", hint: "Try a new strategy when you're stuck." },
];

export default function Badges() {
  return (
    <>
      <h1 className="font-display text-3xl font-semibold">Badge Shelf</h1>
      <p className="mt-1 text-pearl/70">Badges are for effort, clever strategies and brave explaining, not speed.</p>
      <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {BADGES.map((b) => (
          <li key={b.title} className="flex flex-col items-center rounded-3xl bg-white/5 p-5 text-center ring-1 ring-white/10">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-white/10 text-3xl grayscale" aria-hidden>
              {b.icon}
            </span>
            <span className="mt-3 font-display text-lg font-medium">{b.title}</span>
            <span className="mt-1 text-xs text-pearl/60">{b.hint}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
