export default function Journal() {
  return (
    <>
      <h1 className="font-display text-3xl font-semibold">Explorer Journal</h1>
      <p className="mt-1 text-pearl/70">Your voice answers, builds and photos will live here.</p>
      <div className="mt-8 flex flex-col items-center rounded-3xl bg-white/5 p-10 text-center ring-1 ring-white/10">
        <span className="text-6xl" aria-hidden>📓</span>
        <p className="mt-4 font-display text-xl">Nothing here yet</p>
        <p className="mt-1 max-w-xs text-sm text-pearl/60">Finish a Pearl or an OSCE station and your first entry will appear.</p>
      </div>
    </>
  );
}
