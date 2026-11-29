import World from "@/world/WorldClient";
import { getTown } from "@/lib/league";

export default async function WorldPage() {
  const data = await getTown();
  return (
    <main className="mx-auto w-full max-w-[1280px] flex-1 px-3 pb-10 pt-3 sm:px-6 sm:pt-4">
      <header className="mb-2 flex items-baseline justify-between gap-3">
        <h1 className="font-display text-3xl leading-none tracking-wide sm:text-4xl">{data.league}</h1>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-red-500">
          <span className="blink-dot inline-block h-2 w-2 rounded-full bg-red-500" />
          Live · Week {data.week}
        </div>
      </header>
      <World data={data} />
      <footer className="mt-8 border-t border-white/10 pt-3 text-xs text-zinc-500">
        Parody for one fantasy league. Records, rosters and roster moves are real and come from Sleeper.
        Everything anyone says in here is made up.
      </footer>
    </main>
  );
}
