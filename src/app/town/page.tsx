import Link from "next/link";
import Town from "@/components/Town";
import { getTown } from "@/lib/league";

const approvalColor = (a: number) =>
  a < 25 ? "#ef4444" : a < 50 ? "#f59e0b" : "#22c55e";

export default async function Home() {
  const town = await getTown();
  const wire = town.stories.slice(0, 12);
  const hotSeat = [...town.teams].sort((a, b) => a.approval - b.approval);

  return (
    <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-16 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3 pt-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-red-500">
            <span className="blink-dot inline-block h-2 w-2 rounded-full bg-red-500" />
            Live · Week {town.week}
          </div>
          <h1 className="font-display text-6xl leading-none tracking-wide sm:text-7xl">
            {town.league}
          </h1>
        </div>
        <Link href="/" className="text-sm text-zinc-400 underline underline-offset-4 hover:text-white">
          Watch this week&apos;s episode
        </Link>
        <p className="hidden max-w-xs text-sm text-zinc-400">
          The town updates itself from your Sleeper league every 5 minutes. Tap a
          stadium to enter its front office.
        </p>
      </header>

      {wire.length > 0 && (
        <div className="mt-4 flex overflow-hidden rounded-lg border border-red-500/40 bg-red-950/40">
          <div className="font-display z-10 shrink-0 bg-red-600 px-3 py-1.5 text-lg tracking-wider">
            Breaking
          </div>
          <div className="relative flex-1 overflow-hidden">
            <div className="ticker flex w-max items-center gap-10 whitespace-nowrap py-2 pl-6 text-sm font-medium">
              {[...wire, ...wire].map((s, i) => (
                <span key={i} aria-hidden={i >= wire.length}>
                  {s.headline}
                  <span className="pl-10 text-red-500">●</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      <section className="mt-4">
        <Town teams={town.teams} stories={town.stories} />
      </section>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section>
          <h2 className="font-display text-4xl tracking-wide">The wire</h2>
          <ul className="mt-4 space-y-5">
            {wire.map((s) => (
              <li key={s.id} className="border-l-2 border-red-500 pl-4">
                <div className="font-mono text-xs text-zinc-500">
                  {s.when} · {s.team}
                </div>
                <div className="mt-0.5 text-lg font-semibold leading-snug">
                  {s.headline}
                </div>
                <p className="mt-1 text-sm text-zinc-400">{s.sub}</p>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="font-display text-4xl tracking-wide">GM hot seat</h2>
          <ol className="mt-4 space-y-4">
            {hotSeat.map((t) => (
              <li key={t.rosterId}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate font-semibold">{t.name}</span>
                  <span className="font-display text-2xl" style={{ color: approvalColor(t.approval) }}>
                    {t.approval}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10">
                  <div
                    className="h-1.5 rounded-full"
                    style={{ width: `${t.approval}%`, background: approvalColor(t.approval) }}
                  />
                </div>
                <div className="mt-1 text-xs text-zinc-500">
                  @{t.manager} · {t.wins}-{t.losses} · {t.status}
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <footer className="mt-14 border-t border-white/10 pt-4 text-xs text-zinc-500">
        Parody. Records, streaks and transactions are real and come from Sleeper.
        The commentary, approval ratings and everything happening in town are made up.
      </footer>
    </main>
  );
}
