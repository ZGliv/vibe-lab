export default function Home() {
  return (
    <main className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-zinc-950 px-6 text-zinc-50">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 h-[520px] w-[520px] rounded-full bg-gradient-to-br from-fuchsia-500/30 via-violet-500/20 to-cyan-400/20 blur-3xl"
      />
      <div className="relative flex max-w-xl flex-col items-center gap-6 text-center">
        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-xs tracking-wide text-zinc-400">
          v0 · it deploys
        </span>
        <h1 className="text-5xl font-semibold tracking-tight sm:text-7xl">
          vibe
          <span className="bg-gradient-to-r from-fuchsia-400 to-cyan-300 bg-clip-text text-transparent">
            lab
          </span>
        </h1>
        <p className="text-lg leading-8 text-zinc-400">
          A blank canvas two friends are about to turn into something. Push to{" "}
          <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-sm text-zinc-200">
            main
          </code>{" "}
          and this page updates.
        </p>
      </div>
    </main>
  );
}
