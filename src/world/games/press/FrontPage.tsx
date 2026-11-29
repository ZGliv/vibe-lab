"use client";

import type { Team } from "../../types";
import type { Answer } from "./bank";
import { verdictFor } from "./bank";

export type Pick = { answer: Answer; delta: number; late: boolean };

export function headlinesText(league: string, week: number, me: Team, picks: Pick[], approval: number) {
  const v = verdictFor(approval, me.manager);
  return [
    `THE PODIUM POST | ${league}, Week ${week}`,
    `${me.manager} (${me.name}) faces the press`,
    "",
    ...picks.map((p, i) => `${i + 1}. ${p.answer.headline}`),
    "",
    `Final owner approval: ${approval}% | ${v.label.toUpperCase()}`,
  ].join("\n");
}

export default function FrontPage({
  league,
  week,
  me,
  picks,
  approval,
  copied,
  onCopy,
  onAgain,
  onClose,
}: {
  league: string;
  week: number;
  me: Team;
  picks: Pick[];
  approval: number;
  copied: boolean;
  onCopy: () => void;
  onAgain: () => void;
  onClose: () => void;
}) {
  const worstIdx = picks.reduce((w, p, i) => (p.delta < picks[w].delta ? i : w), 0);
  const worst = picks[worstIdx];
  const rest = picks.filter((_, i) => i !== worstIdx);
  const v = verdictFor(approval, me.manager);
  const start = me.approval;
  const stamp =
    v.tone === "kept" ? "border-emerald-700 text-emerald-700" : v.tone === "hot" ? "border-amber-600 text-amber-700" : "border-red-700 text-red-700";

  return (
    <div className="pc-in mx-auto w-full max-w-4xl px-3 py-3 sm:px-6 sm:py-6">
      <article className="relative overflow-hidden rounded-sm bg-[#f1ece1] px-3 pb-4 pt-3 text-zinc-900 shadow-[0_10px_40px_rgba(0,0,0,0.6)] sm:px-8 sm:pb-8 sm:pt-6">
        <header className="border-b-4 border-double border-zinc-900 pb-1 text-center">
          <h2 className="font-display text-4xl leading-none tracking-wide sm:text-7xl">The Podium Post</h2>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-x-3 text-[10px] font-semibold uppercase tracking-widest text-zinc-600 sm:text-xs">
            <span>{league}</span>
            <span>Week {week}</span>
            <span>Late edition</span>
            <span>Price: your dignity</span>
          </div>
        </header>

        <div className="mt-3 grid gap-3 sm:mt-5 sm:grid-cols-[1fr_auto] sm:gap-6">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-red-700 sm:text-xs">Exclusive · {me.name}</p>
            <h3 className="font-display mt-1 break-words text-3xl leading-[0.95] sm:text-6xl">{worst.answer.headline}</h3>
            <p className="mt-2 border-l-4 border-red-700 pl-2 text-sm italic leading-snug text-zinc-700 sm:text-base">
              “{worst.answer.quote}”
              <span className="not-italic text-zinc-500"> · GM {me.manager}{worst.late ? ", on autopilot after freezing at the mic" : ""}</span>
            </p>
          </div>
          <div className="flex flex-row items-center gap-3 sm:flex-col sm:justify-center">
            <div className={`font-display -rotate-6 rounded border-4 px-3 py-1 text-center text-2xl leading-none sm:text-4xl ${stamp}`}>
              {v.label}
            </div>
            <div className="text-xs leading-tight sm:text-center">
              <div className="font-semibold uppercase tracking-wider text-zinc-500">Owner approval</div>
              <div className="font-display text-3xl leading-none sm:text-5xl">{approval}%</div>
              <div className="text-zinc-500">
                was {start}% ({approval - start >= 0 ? "+" : ""}
                {approval - start})
              </div>
            </div>
          </div>
        </div>
        <p className="mt-2 text-xs text-zinc-700 sm:text-sm">{v.line}</p>

        <div className="mt-3 grid gap-x-6 gap-y-2 border-t-2 border-zinc-900 pt-2 sm:mt-5 sm:grid-cols-2">
          {rest.map((p, i) => (
            <div key={i} className="min-w-0 border-b border-zinc-400/60 pb-2">
              <h4 className="font-display break-words text-lg leading-tight sm:text-2xl">{p.answer.headline}</h4>
              <p className="line-clamp-2 text-xs text-zinc-600">“{p.answer.quote}”</p>
            </div>
          ))}
        </div>
      </article>

      <div className="mt-3 flex flex-wrap justify-center gap-2 sm:mt-5">
        <button
          onClick={onCopy}
          className="min-h-[44px] rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-500"
        >
          {copied ? "Copied" : "Copy headlines"}
        </button>
        <button
          onClick={onAgain}
          className="min-h-[44px] rounded-lg border border-white/25 px-4 text-sm font-semibold text-white hover:bg-white/10"
        >
          Do it again
        </button>
        <button
          onClick={onClose}
          className="min-h-[44px] rounded-lg border border-white/25 px-4 text-sm font-semibold text-zinc-300 hover:bg-white/10"
        >
          Close
        </button>
      </div>
    </div>
  );
}
