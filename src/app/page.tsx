import Link from "next/link";
import Show from "@/components/Show";
import { EPISODE } from "@/data/episode";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-[1100px] flex-1 px-4 pb-16 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3 pb-4 pt-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-red-500">
            <span className="blink-dot inline-block h-2 w-2 rounded-full bg-red-500" />
            Week {EPISODE.week} episode
          </div>
          <h1 className="font-display text-5xl leading-none tracking-wide sm:text-7xl">
            The {EPISODE.league} Report
          </h1>
        </div>
        <Link href="/town" className="text-sm text-zinc-400 underline underline-offset-4 hover:text-white">
          League town map
        </Link>
      </header>

      <Show />

      <footer className="mt-12 border-t border-white/10 pt-4 text-xs text-zinc-500">
        Parody for one fantasy league. Records and roster moves are real and come
        from Sleeper. The hosts, the reporting and the opinions are made up.
      </footer>
    </main>
  );
}
