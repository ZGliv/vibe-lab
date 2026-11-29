"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { OverlayProps } from "../types";
import { buildPresser, CROWD_LINE, KIND_LABEL, ord, type Answer, type Kind } from "./press/bank";
import FrontPage, { headlinesText, type Pick } from "./press/FrontPage";
import { REPORTERS } from "./press/reporters";
import Scene from "./press/Scene";

const LIMIT_S = 15;

const KIND_STYLE: Record<Kind, string> = {
  corporate: "bg-zinc-600 text-zinc-100",
  blame: "bg-amber-500 text-black",
  meltdown: "bg-red-600 text-white",
  honest: "bg-emerald-500 text-black",
};

const STYLES = `
@keyframes pc-flash { 0% { opacity: 0 } 6% { opacity: .9 } 100% { opacity: 0 } }
.pc-flash { opacity: 0; animation: pc-flash .75s ease-out both }
@keyframes pc-pop { 0% { transform: scale(.2); opacity: 0 } 25% { opacity: 1 } 100% { transform: scale(1.7); opacity: 0 } }
.pc-pop { opacity: 0; animation: pc-pop .55s ease-out both }
@keyframes pc-timer { from { width: 100% } to { width: 0% } }
@keyframes pc-heat { 0% { background: #f59e0b } 60% { background: #f97316 } 100% { background: #dc2626 } }
.pc-timer { animation: pc-timer ${LIMIT_S}s linear forwards, pc-heat ${LIMIT_S}s linear forwards }
@keyframes pc-crowd { 0% { transform: translateY(-8px) scale(.9); opacity: 0 } 12% { opacity: 1; transform: none } 80% { opacity: 1 } 100% { opacity: 0 } }
.pc-crowd { animation: pc-crowd 3.4s ease-out forwards }
@keyframes pc-hand { from { transform: rotate(-7deg) } to { transform: rotate(7deg) } }
.pc-hand { transform-box: fill-box; transform-origin: 0% 100%; animation: pc-hand .3s ease-in-out infinite alternate }
@keyframes pc-in { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
.pc-in { animation: pc-in .3s ease-out both }
@keyframes pc-throb { 50% { opacity: .45 } }
.pc-throb { animation: pc-throb .8s ease-in-out infinite }
@media (prefers-reduced-motion: reduce) {
  .pc-flash, .pc-pop, .pc-hand, .pc-throb { animation: none; opacity: 0 }
}
`;

type Phase = "intro" | "ask" | "react" | "front";

const clamp = (n: number) => Math.max(0, Math.min(100, n));

export default function PressConference({ data, team, onClose }: OverlayProps) {
  const [teamId, setTeamId] = useState(team.rosterId);
  const me = data.teams.find((t) => t.rosterId === teamId) ?? team;
  const [seed, setSeed] = useState(team.rosterId * 7919 + data.week);
  const questions = useMemo(() => buildPresser(data, me, seed), [data, me, seed]);

  const [phase, setPhase] = useState<Phase>("intro");
  const [qi, setQi] = useState(0);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [flash, setFlash] = useState(0);
  const [copied, setCopied] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);

  const approval = picks.reduce((a, p) => clamp(a + p.delta), me.approval);
  const q = questions[qi];
  const current = phase === "react" ? picks[picks.length - 1] : null;

  function answer(a: Answer, late = false) {
    if (phase !== "ask") return;
    setPicks((p) => [...p, { answer: a, delta: a.delta - (late ? 2 : 0), late }]);
    setFlash((f) => f + 1);
    setPhase("react");
  }

  const onTimeout = useEffectEvent(() => {
    const a = q.answers.find((x) => x.kind === "corporate") ?? q.answers[0];
    answer(a, true);
  });

  useEffect(() => {
    if (phase !== "ask") return;
    const id = setTimeout(() => onTimeout(), LIMIT_S * 1000);
    return () => clearTimeout(id);
  }, [phase, qi]);

  // Keep the live question / reaction on screen when the frame is small and the overlay scrolls.
  useEffect(() => {
    if (phase === "front") root.current?.parentElement?.scrollTo({ top: 0 });
    else panel.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [phase, qi]);

  function next() {
    if (qi + 1 >= questions.length) setPhase("front");
    else {
      setQi(qi + 1);
      setPhase("ask");
    }
  }

  function reset(to: Phase, rosterId = teamId) {
    setTeamId(rosterId);
    setSeed(Math.floor(Math.random() * 2 ** 31));
    setQi(0);
    setPicks([]);
    setCopied(false);
    setFlash(0);
    setPhase(to);
  }

  function copy() {
    const text = headlinesText(data.league, data.week, me, picks, approval);
    const fallback = () => {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      setCopied(ok);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => setCopied(true), fallback);
    else fallback();
  }

  const meterColor = approval >= 60 ? "bg-emerald-500" : approval >= 35 ? "bg-amber-500" : "bg-red-600";
  const reporter = q ? REPORTERS[q.reporter] : null;
  const tailLeft = q ? 8 + q.reporter * (84 / 5) : 50;

  return (
    <div ref={root} className="flex min-h-full flex-col bg-[#070a12] text-zinc-100">
      <style>{STYLES}</style>

      {/* top bar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-white/10 bg-[#070a12]/95 px-2 py-1.5 backdrop-blur sm:gap-3 sm:px-4 sm:py-2">
        <h2 className="font-display hidden text-2xl leading-none tracking-wide text-red-500 md:block">Press Conference</h2>
        <label className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-zinc-400 md:flex-none">
          <span className="hidden sm:inline">GM of</span>
          <select
            value={teamId}
            onChange={(e) => reset("intro", Number(e.target.value))}
            className="min-h-[40px] min-w-0 flex-1 truncate rounded-md border border-white/15 bg-zinc-900 px-2 text-sm text-white md:max-w-[240px]"
            aria-label="Team you are speaking for"
          >
            {[...data.teams]
              .sort((a, b) => a.rank - b.rank)
              .map((t) => (
                <option key={t.rosterId} value={t.rosterId}>
                  {t.rank}. {t.name} ({t.manager})
                </option>
              ))}
          </select>
        </label>
        <div className="flex items-center gap-1.5 md:ml-auto" title="Owner approval">
          <span className="hidden text-[10px] font-semibold uppercase tracking-widest text-zinc-400 sm:inline">Owner approval</span>
          <div className="relative h-3 w-16 overflow-hidden rounded-full bg-white/10 sm:w-32">
            <div className={`h-full rounded-full transition-all duration-700 ${meterColor}`} style={{ width: `${approval}%` }} />
          </div>
          <span className="font-display w-9 text-xl leading-none">{approval}%</span>
          {current && (
            <span
              key={picks.length}
              className={`pc-in font-display text-xl leading-none ${current.delta >= 0 ? "text-emerald-400" : "text-red-500"}`}
            >
              {current.delta >= 0 ? "+" : ""}
              {current.delta}
            </span>
          )}
        </div>
        <button
          onClick={onClose}
          className="min-h-[40px] rounded-md border border-white/20 px-3 text-sm text-zinc-200 hover:bg-white/10"
        >
          Close
        </button>
      </div>

      {phase === "front" ? (
        <FrontPage
          league={data.league}
          week={data.week}
          me={me}
          picks={picks}
          approval={approval}
          copied={copied}
          onCopy={copy}
          onAgain={() => reset("ask")}
          onClose={onClose}
        />
      ) : (
        <>
          <Scene
            active={phase === "intro" || !q ? null : phase === "react" ? q.jabBy : q.reporter}
            flashKey={flash}
            shock={current?.answer.crowd === "gasp"}
            crowdLine={current ? CROWD_LINE[current.answer.crowd] : null}
            manager={me.manager}
          />

          <div className="mx-auto w-full max-w-5xl flex-1 px-2 pb-3 pt-2 sm:px-4 sm:pt-3">
            {phase === "intro" && (
              <div className="pc-in flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                <div className="min-w-0">
                  <p className="font-display text-2xl leading-none text-white sm:text-4xl">
                    The press is waiting, GM {me.manager}.
                  </p>
                  <p className="mt-1 text-xs text-zinc-400 sm:text-sm">
                    {me.name} · {me.wins}-{me.losses} · {ord(me.rank)} of {data.teams.length} · {me.streak === 0 ? "no streak" : `${Math.abs(me.streak)}${me.streak > 0 ? "W" : "L"} streak`} · approval {me.approval}%.
                    {" "}Five questions, {LIMIT_S} seconds each. Stall and your mouth goes corporate on autopilot.
                  </p>
                </div>
                <button
                  onClick={() => setPhase("ask")}
                  className="font-display min-h-[44px] shrink-0 rounded-lg bg-red-600 px-5 text-xl tracking-wide text-white shadow-[0_0_24px_rgba(220,38,38,0.45)] hover:bg-red-500"
                >
                  Step up to the podium
                </button>
              </div>
            )}

            {(phase === "ask" || phase === "react") && q && reporter && (
              <div key={qi} ref={panel} className="pc-in scroll-mt-14">
                {/* shouted question */}
                <div className="relative rounded-2xl bg-white px-3 py-2 text-zinc-900 sm:px-5 sm:py-3">
                  <span
                    className="absolute -top-2 h-4 w-4 -translate-x-1/2 rotate-45 bg-white"
                    style={{ left: `${tailLeft}%` }}
                    aria-hidden
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-red-700 sm:text-xs">
                      {reporter.name} <span className="font-medium normal-case text-zinc-500">· {reporter.outlet}</span>
                    </p>
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                      Question {qi + 1} of {questions.length}
                    </p>
                  </div>
                  <p className="mt-0.5 text-sm font-semibold leading-snug sm:text-lg">{q.text}</p>
                  {phase === "ask" && (
                    <div className="mt-2">
                      <div className="h-1.5 overflow-hidden rounded-full bg-zinc-200">
                        <div key={`t-${qi}`} className="pc-timer h-full rounded-full" />
                      </div>
                      <p className="pc-throb mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                        The room is getting restless
                      </p>
                    </div>
                  )}
                </div>

                {phase === "ask" && (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {q.answers.map((a, i) => (
                      <button
                        key={i}
                        onClick={() => answer(a)}
                        className="group flex min-h-[44px] flex-col items-start gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-left transition hover:border-red-500/70 hover:bg-red-600/10 active:scale-[0.99]"
                      >
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${KIND_STYLE[a.kind]}`}>
                          {KIND_LABEL[a.kind]}
                        </span>
                        <span className="text-xs leading-snug text-zinc-200 sm:text-sm">“{a.quote}”</span>
                      </button>
                    ))}
                  </div>
                )}

                {phase === "react" && current && (
                  <div className="mt-2 grid gap-2 sm:grid-cols-[1.1fr_1fr] sm:gap-3">
                    <div className="flex min-w-0 flex-col gap-2">
                      <div className="pc-in rounded-xl border-l-4 border-red-600 bg-zinc-900 px-3 py-2">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                          You{current.late ? ", after freezing for 15 seconds" : ""}
                        </p>
                        <p className="text-sm leading-snug text-white sm:text-base">“{current.answer.quote}”</p>
                      </div>
                      <div className="pc-in rounded-xl bg-white/[0.04] px-3 py-2" style={{ animationDelay: "500ms" }}>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                          {REPORTERS[q.jabBy].name}, {REPORTERS[q.jabBy].outlet}
                        </p>
                        <p className="text-sm italic leading-snug text-zinc-200">“{current.answer.jab}”</p>
                      </div>
                    </div>
                    <div className="flex min-w-0 flex-col gap-2">
                      <div className="pc-in rounded-sm bg-[#f1ece1] px-3 py-2 text-zinc-900" style={{ animationDelay: "900ms" }}>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-red-700">Tomorrow&apos;s headline</p>
                        <p className="font-display break-words text-xl leading-[1.05] sm:text-3xl">{current.answer.headline}</p>
                      </div>
                      <button
                        onClick={next}
                        className="font-display min-h-[44px] rounded-lg bg-red-600 px-4 text-lg tracking-wide text-white hover:bg-red-500"
                      >
                        {qi + 1 >= questions.length ? "Read tomorrow's paper" : "Next question"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
