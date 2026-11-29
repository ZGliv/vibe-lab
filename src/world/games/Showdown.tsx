"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { OverlayProps, Team } from "../types";
import Face from "./showdown/Face";
import {
  type Actor,
  type DefCall,
  type Game,
  type Lineup,
  type OffCall,
  REG,
  cpuDefense,
  cpuOffense,
  inOvertime,
  lineup,
  newGame,
  newSeed,
  nextDrive,
  playDown,
  spread,
  tieVerdict,
  verdict,
} from "./showdown/engine";

type Challenge = { me: number; vs: number; seed: number; score: [number, number] };

/** The World clears the hash when a room loads, so fall back to the URL the page was opened with. */
let navConsumed = false;
function readChallenge(): Challenge | null {
  if (typeof window === "undefined") return null;
  const hashes = [window.location.hash];
  if (!navConsumed) {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    try {
      if (nav?.name) hashes.push(new URL(nav.name).hash);
    } catch {}
  }
  for (const h of hashes) {
    if (!h.includes("overlay=showdown")) continue;
    const p = new URLSearchParams(h.replace(/^#/, ""));
    const me = Number(p.get("me"));
    const vs = Number(p.get("vs"));
    const m = /^(\d+)-(\d+)$/.exec(p.get("score") ?? "");
    if (!me || !vs || !m || me === vs) continue;
    const seed = Number(p.get("seed")) >>> 0;
    return { me, vs, seed: seed || newSeed(), score: [Number(m[1]), Number(m[2])] };
  }
  return null;
}

const OFF_CALLS: { call: OffCall; label: string; hint: string }[] = [
  { call: "run", label: "Run", hint: "Beats Cover" },
  { call: "short", label: "Short pass", hint: "Beats Blitz" },
  { call: "deep", label: "Deep shot", hint: "Beats Stuff" },
];
const DEF_CALLS: { call: DefCall; label: string; hint: string }[] = [
  { call: "blitz", label: "Blitz", hint: "Kills deep shots" },
  { call: "cover", label: "Cover", hint: "Smothers short passes" },
  { call: "stuff", label: "Stuff the run", hint: "Eats the run" },
];
const CALL_NAME: Record<OffCall | DefCall, string> = {
  run: "Run",
  short: "Short pass",
  deep: "Deep shot",
  fg: "Field goal",
  blitz: "Blitz",
  cover: "Cover",
  stuff: "Stuff the run",
};

const record = (t: Team) => `${t.wins}-${t.losses}`;
const downTxt = (g: Game) => {
  const n = ["1st", "2nd", "3rd", "4th"][g.down - 1] ?? "4th";
  return `${n} & ${g.toGo >= g.ballOn ? "Goal" : g.toGo}`;
};

/** Field x position (percent) for a spot measured in yards to the goal line. 50 on the left, goal line at 88%. */
const xOf = (y: number) => Math.max(1.5, Math.min(97, ((50 - y) / 50) * 88));

export default function Showdown({ data, team, onClose }: OverlayProps) {
  const teams = data.teams;
  const [challenge] = useState(readChallenge);
  const [meId, setMeId] = useState(() =>
    challenge && teams.some((t) => t.rosterId === challenge.vs) ? challenge.vs : team.rosterId,
  );
  const [oppId, setOppId] = useState<number | null>(() =>
    challenge && teams.some((t) => t.rosterId === challenge.me) ? challenge.me : null,
  );
  const [game, setGame] = useState<Game | null>(null);
  const [showEnd, setShowEnd] = useState(false);
  const [locked, setLocked] = useState(false);
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  const [linkText, setLinkText] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    navConsumed = true;
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const me = teams.find((t) => t.rosterId === meId) ?? team;
  const opp = teams.find((t) => t.rosterId === oppId) ?? null;
  const ups = useMemo<[Lineup, Lineup] | null>(() => (opp ? [lineup(me), lineup(opp)] : null), [me, opp]);
  const challenger = challenge ? teams.find((t) => t.rosterId === challenge.me) : undefined;
  const challenged = challenge ? teams.find((t) => t.rosterId === challenge.vs) : undefined;

  const scrollTop = () => top.current?.scrollIntoView({ block: "start" });

  const start = (vs: number, seed = newSeed()) => {
    setOppId(vs);
    setGame(newGame(seed));
    setShowEnd(false);
    setCopied("idle");
    setLinkText("");
    scrollTop();
  };

  const call = (c: OffCall | DefCall) => {
    if (!game || !ups || locked || game.driveOver) return;
    const userOnOffense = game.offense === 0;
    const off = userOnOffense ? (c as OffCall) : cpuOffense(game);
    const def = userOnOffense ? cpuDefense(game) : (c as DefCall);
    setGame(playDown(game, off, def, ups, teams));
    setLocked(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setLocked(false), 650);
  };

  const advance = () => {
    if (!game) return;
    if (game.over) {
      setShowEnd(true);
      scrollTop();
    } else setGame(nextDrive(game));
  };

  const copyLink = async () => {
    if (!game || !opp) return;
    const url = `${window.location.origin}/world#overlay=showdown&me=${me.rosterId}&vs=${opp.rosterId}&seed=${game.seed}&score=${game.score[0]}-${game.score[1]}`;
    setLinkText(url);
    try {
      await navigator.clipboard.writeText(url);
      setCopied("ok");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch {}
      ta.remove();
      setCopied(ok ? "ok" : "fail");
    }
  };

  return (
    <div ref={top} className="relative min-h-full bg-[#070a12] text-zinc-100">
      <style>{`
        @keyframes sd-bob { 0%,100% { transform: rotate(-7deg) } 50% { transform: rotate(7deg) translateY(-2px) } }
        .sd-bob { animation: sd-bob 0.9s ease-in-out infinite; transform-origin: 50% 90%; }
        @keyframes sd-pop { 0% { transform: scale(0.6); opacity: 0 } 60% { transform: scale(1.08); opacity: 1 } 100% { transform: scale(1) } }
        .sd-pop { animation: sd-pop 0.35s ease-out both; }
      `}</style>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-cover bg-center opacity-25 sm:h-72"
        style={{ backgroundImage: "url(/art/stadium.jpg)" }}
      />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-gradient-to-b from-transparent to-[#070a12] sm:h-72" />

      <div className="relative mx-auto flex max-w-5xl flex-col gap-2 p-2 sm:gap-3 sm:p-4">
        <header className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-2xl leading-none tracking-wide lg:text-4xl">
              <span className="text-red-500">Showdown</span> at the stadium
            </h2>
            <p className="hidden text-xs text-zinc-400 sm:block">
              {data.league} · 1v1 · real rosters · Rick on the call
            </p>
          </div>
          <button
            onClick={onClose}
            className="min-h-10 shrink-0 rounded-lg border border-white/20 bg-white/5 px-3 text-sm font-semibold hover:bg-white/10"
          >
            Close ✕
          </button>
        </header>

        {!game || !opp || !ups ? (
          <PickScreen
            teams={teams}
            me={me}
            setMeId={(id) => {
              setMeId(id);
              if (id === oppId) setOppId(null);
            }}
            preselected={oppId}
            banner={
              challenge && challenger && challenged
                ? { challenge, challenger, challenged }
                : null
            }
            onPick={(id) => start(id, challenge && id === challenge.me && meId === challenge.vs ? challenge.seed : undefined)}
          />
        ) : showEnd ? (
          <EndScreen
            game={game}
            me={me}
            opp={opp}
            copied={copied}
            linkText={linkText}
            onCopy={copyLink}
            onRematch={() => start(opp.rosterId)}
            onPickAnother={() => {
              setGame(null);
              setShowEnd(false);
              setOppId(null);
              scrollTop();
            }}
          />
        ) : (
          <GameScreen game={game} me={me} opp={opp} ups={ups} locked={locked} onCall={call} onAdvance={advance} />
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- pick

function PickScreen({
  teams,
  me,
  setMeId,
  preselected,
  banner,
  onPick,
}: {
  teams: Team[];
  me: Team;
  setMeId: (id: number) => void;
  preselected: number | null;
  banner: { challenge: Challenge; challenger: Team; challenged: Team } | null;
  onPick: (id: number) => void;
}) {
  const others = [...teams].filter((t) => t.rosterId !== me.rosterId).sort((a, b) => a.rank - b.rank);
  const pre = others.find((t) => t.rosterId === preselected);
  return (
    <div className="flex flex-col gap-2 sm:gap-3">
      {banner && pre && (
        <div className="sd-pop rounded-xl border border-red-500/60 bg-red-950/60 p-3">
          <p className="font-display text-lg leading-tight tracking-wide sm:text-3xl">
            {challengeLine(banner)} Think you can do better?
          </p>
          <button
            onClick={() => onPick(pre.rosterId)}
            className="mt-2 min-h-10 rounded-lg bg-red-600 px-4 py-1 font-display text-base leading-tight tracking-wider hover:bg-red-500 sm:text-lg"
          >
            Accept: play as {me.manager} vs {pre.manager}
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/5 p-2">
        <span className="text-xs uppercase tracking-wider text-zinc-400">You are</span>
        <span className="font-display text-xl leading-none tracking-wide">{me.manager}</span>
        <span className="text-xs text-zinc-400">({record(me)})</span>
        <label className="ml-auto flex items-center gap-2 text-xs text-zinc-400">
          <span className="hidden sm:inline">Play as someone else</span>
          <select
            value={me.rosterId}
            onChange={(e) => setMeId(Number(e.target.value))}
            aria-label="Play as someone else"
            className="min-h-10 max-w-[11rem] rounded-lg border border-white/20 bg-zinc-900 px-2 text-sm text-zinc-100"
          >
            {teams.map((t) => (
              <option key={t.rosterId} value={t.rosterId}>
                {t.manager}
              </option>
            ))}
          </select>
        </label>
      </div>

      <h3 className="font-display text-lg leading-none tracking-wider text-zinc-300 sm:text-2xl">Pick your opponent</h3>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {others.map((t) => {
          const line = spread(me, t, teams);
          return (
            <button
              key={t.rosterId}
              onClick={() => onPick(t.rosterId)}
              className={`flex min-h-14 min-w-0 items-center gap-3 rounded-xl border p-2 text-left transition hover:border-red-500 hover:bg-red-950/40 ${
                t.rosterId === preselected ? "border-red-500 bg-red-950/40" : "border-white/10 bg-white/5"
              }`}
            >
              <Face
                who={{ name: t.manager, headshot: t.avatar, logo: false, tag: "" }}
                size={40}
                ring="ring-white/30"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{t.name}</div>
                <div className="truncate text-xs text-zinc-400">
                  {t.manager} · {record(t)} · {ordinalRank(t.rank)}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">Rick&apos;s line</div>
                <div className={`font-display text-lg leading-none ${line > 0 ? "text-emerald-400" : line < 0 ? "text-red-400" : "text-zinc-300"}`}>
                  {line === 0 ? "PICK" : line > 0 ? `You -${line}` : `You +${-line}`}
                </div>
              </div>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-zinc-500">
        3 drives each from the 25. Call a play on offence, call a defence when they have the ball. Rick&apos;s line comes
        from real records, points and streaks. Nobody&apos;s stats are made up, just their humiliation.
      </p>
    </div>
  );
}

function challengeLine({ challenge, challenger, challenged }: { challenge: Challenge; challenger: Team; challenged: Team }) {
  const [a, b] = challenge.score;
  if (a > b) return `${challenger.manager} beat ${challenged.manager} ${a}-${b}.`;
  if (a < b) return `${challenger.manager} lost to ${challenged.manager} ${a}-${b} and still sent the link.`;
  return `${challenger.manager} tied ${challenged.manager} ${a}-${b}.`;
}

const ordinalRank = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

// ---------------------------------------------------------------- game

function GameScreen({
  game,
  me,
  opp,
  ups,
  locked,
  onCall,
  onAdvance,
}: {
  game: Game;
  me: Team;
  opp: Team;
  ups: [Lineup, Lineup];
  locked: boolean;
  onCall: (c: OffCall | DefCall) => void;
  onAdvance: () => void;
}) {
  const userOff = game.offense === 0;
  const offUp = ups[game.offense];
  const last = game.last && game.last.off === game.offense ? game.last : null;
  const freshDrive = !last;
  const OT = inOvertime(game);
  const n = game.drives.filter((d) => d.side === game.offense).length + (game.driveOver ? 0 : 1);
  const driveLabel = OT ? "Overtime" : `${userOff ? "Your" : "Their"} drive ${Math.min(3, Math.max(1, n))} of 3`;

  const rb = offUp.rbs[0]?.name ?? offUp.qb?.name ?? "the QB";
  const wr = offUp.recs[0]?.name ?? "anyone";
  const qb = offUp.qb?.name ?? "the backup";
  const k = offUp.k?.name ?? "no kicker";
  const subs: Record<OffCall, string> = { run: rb, short: wr, deep: qb, fg: `${game.ballOn + 17} yds · ${k}` };

  return (
    <div className="flex flex-col gap-2 sm:gap-3">
      <Scoreboard game={game} me={me} opp={opp} />

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs sm:text-sm">
        <span className="font-display text-lg leading-none tracking-wider text-amber-300 sm:text-2xl">
          {game.driveOver ? "Drive over" : downTxt(game)}{" "}
          {!game.driveOver && <span className="text-zinc-400">· ball on the {game.ballOn}</span>}
        </span>
        <span className={`rounded-full px-2 py-0.5 font-semibold ${userOff ? "bg-emerald-900/60 text-emerald-200" : "bg-red-900/60 text-red-200"}`}>
          {userOff ? `${me.manager} on offence` : `${opp.manager} on offence`} · {driveLabel}
        </span>
      </div>

      <Field game={game} attacking={ups[game.offense].team} defending={ups[game.offense === 0 ? 1 : 0].team} userOff={userOff} />

      <PlayCard game={game} freshDrive={freshDrive} userOff={userOff} me={me} opp={opp} />

      {game.driveOver ? (
        <button
          onClick={onAdvance}
          disabled={locked}
          className="min-h-12 rounded-xl bg-red-600 font-display text-2xl tracking-wider hover:bg-red-500 disabled:opacity-50"
        >
          {game.over ? "Final whistle →" : "Next drive →"}
        </button>
      ) : (
        <div>
          <p className="mb-1 text-[11px] uppercase tracking-wider text-zinc-400">
            {userOff ? "Call your play" : `${opp.manager} has the ball. Call your defence`}
          </p>
          <div className={`grid gap-2 ${userOff && game.down === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
            {userOff
              ? [...OFF_CALLS, ...(game.down === 4 ? [{ call: "fg" as const, label: "Field goal", hint: "" }] : [])].map((c) => (
                  <CallButton key={c.call} label={c.label} sub={subs[c.call]} hint={c.hint} disabled={locked} onClick={() => onCall(c.call)} accent={c.call === "fg"} />
                ))
              : DEF_CALLS.map((c) => (
                  <CallButton key={c.call} label={c.label} sub={c.hint} disabled={locked} onClick={() => onCall(c.call)} />
                ))}
          </div>
          {userOff && game.down === 4 && (
            <p className="mt-1 text-[11px] text-zinc-500">4th down: go for it with a play, or kick it.</p>
          )}
        </div>
      )}
    </div>
  );
}

function CallButton({
  label,
  sub,
  hint,
  disabled,
  onClick,
  accent = false,
}: {
  label: string;
  sub: string;
  hint?: string;
  disabled: boolean;
  onClick: () => void;
  accent?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-12 min-w-0 flex-col items-center justify-center rounded-xl border px-1 py-1 transition active:scale-95 disabled:opacity-50 ${
        accent ? "border-amber-400/60 bg-amber-900/40 hover:bg-amber-800/50" : "border-white/15 bg-white/5 hover:border-red-500 hover:bg-red-950/50"
      }`}
    >
      <span className="font-display text-lg leading-none tracking-wider sm:text-2xl">{label}</span>
      <span className="w-full truncate text-center text-[10px] text-zinc-400 sm:text-xs">{sub}</span>
      {hint && <span className="hidden text-[10px] text-zinc-500 sm:block">{hint}</span>}
    </button>
  );
}

function Scoreboard({ game, me, opp }: { game: Game; me: Team; opp: Team }) {
  const side = (t: Team, s: number, has: boolean, you: boolean) => (
    <div className={`flex min-w-0 flex-1 items-center gap-2 ${you ? "" : "flex-row-reverse text-right"}`}>
      <Face who={{ name: t.manager, headshot: t.avatar, logo: false, tag: "" }} size={32} ring={has ? "ring-amber-300" : "ring-white/20"} />
      <div className="min-w-0">
        <div className="truncate text-xs font-semibold sm:text-sm">
          {you ? "You · " : ""}
          {t.manager}
        </div>
        <div className="hidden truncate text-[11px] text-zinc-400 sm:block">{t.name}</div>
      </div>
      <div className={`font-display text-4xl leading-none tabular-nums sm:text-6xl ${you ? "ml-auto" : "mr-auto"}`}>{s}</div>
    </div>
  );
  return (
    <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/60 px-2 py-1.5 sm:px-4 sm:py-2">
      {side(me, game.score[0], game.offense === 0 && !game.driveOver, true)}
      <div className="shrink-0 px-1 text-center font-display text-sm leading-none text-zinc-500 sm:text-lg">
        {inOvertime(game) ? "OT" : `Drive ${Math.min(game.poss + 1, REG)}/${REG}`}
      </div>
      {side(opp, game.score[1], game.offense === 1 && !game.driveOver, false)}
    </div>
  );
}

function Field({ game, attacking, defending, userOff }: { game: Game; attacking: Team; defending: Team; userOff: boolean }) {
  const last = game.last && game.last.off === game.offense ? game.last : null;
  const spot = last ? last.to : game.ballOn;
  const carrier: Actor | null = last ? last.actor : null;
  const goalToGo = game.toGo >= game.ballOn;
  const marks = [5, 10, 15, 20, 25, 30, 35, 40, 45];
  return (
    <div
      className="relative h-24 w-full overflow-hidden rounded-xl border border-white/10 sm:h-36 lg:h-44"
      style={{
        background:
          "repeating-linear-gradient(90deg, #14532d 0 8.8%, #166534 8.8% 17.6%)",
      }}
    >
      {/* end zone */}
      <div
        className={`absolute inset-y-0 right-0 flex w-[12%] items-center justify-center ${userOff ? "bg-red-800/80" : "bg-sky-800/80"}`}
      >
        <span className="rotate-90 whitespace-nowrap font-display text-[10px] tracking-widest text-white/80 sm:text-base">
          {defending.manager}
        </span>
      </div>
      {/* yard lines */}
      {marks.map((y) => (
        <div key={y} className="absolute inset-y-0 w-px bg-white/35" style={{ left: `${xOf(y)}%` }} />
      ))}
      <div className="absolute inset-y-0 w-0.5 bg-white/80" style={{ left: "88%" }} />
      <div className="absolute inset-y-0 left-0 w-0.5 bg-white/60" />
      {[40, 30, 20, 10].map((y) => (
        <span
          key={y}
          className="absolute bottom-0.5 -translate-x-1/2 font-display text-xs text-white/60 sm:bottom-1 sm:text-xl"
          style={{ left: `${xOf(y)}%` }}
        >
          {y}
        </span>
      ))}
      <span className="absolute bottom-0.5 left-1 font-display text-xs text-white/60 sm:bottom-1 sm:text-xl">50</span>

      {!game.driveOver && (
        <>
          <div
            className="absolute inset-y-0 w-1 bg-sky-400/90 transition-[left] duration-700"
            style={{ left: `${xOf(game.ballOn)}%` }}
            title="Line of scrimmage"
          />
          {!goalToGo && (
            <div
              className="absolute inset-y-0 w-1 bg-yellow-300/90 transition-[left] duration-700"
              style={{ left: `${xOf(game.ballOn - game.toGo)}%` }}
              title="First down"
            />
          )}
        </>
      )}

      {/* ball carrier bobblehead; keyed per drive so a new drive snaps back to the 25 instead of sliding */}
      <div
        key={game.poss}
        className="absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-[900ms] ease-out"
        style={{ left: `${xOf(spot)}%` }}
      >
        {carrier ? (
          <div className="flex flex-col items-center">
            <div className="block sm:hidden">
              <Face who={carrier} size={34} bobble />
            </div>
            <div className="hidden sm:block">
              <Face who={carrier} size={64} bobble />
            </div>
            <span className="mt-0.5 text-sm leading-none sm:text-lg">🏈</span>
          </div>
        ) : (
          <span className="text-xl sm:text-3xl">🏈</span>
        )}
      </div>

      <div className="absolute left-1 top-1 rounded bg-black/50 px-1.5 py-0.5 text-[10px] font-semibold text-white/90 sm:text-xs">
        {attacking.manager} →
      </div>
    </div>
  );
}

function PlayCard({ game, freshDrive, userOff, me, opp }: { game: Game; freshDrive: boolean; userOff: boolean; me: Team; opp: Team }) {
  const p = game.last;
  if (freshDrive || !p) {
    const who = userOff ? me : opp;
    return (
      <div className="rounded-xl border border-white/10 bg-white/5 p-2 sm:p-3">
        {p && (
          <p className="mb-1 text-xs text-zinc-400">
            Last drive: <span className="font-semibold text-zinc-200">{p.headline}</span>
          </p>
        )}
        <p className="text-sm leading-snug sm:text-base">
          <span className="font-display tracking-wider text-red-400">Rick:</span>{" "}
          {userOff
            ? `${who.manager} takes over at the 25. ${who.manager}, you're ${record(who)}. Don't fuck this up.`
            : `${who.manager} has the ball at the 25. Pick a defence and stop this clown.`}
        </p>
      </div>
    );
  }
  const youOff = p.off === 0;
  const yourCall = youOff ? p.offCall : p.defCall;
  const theirCall = youOff ? p.defCall : p.offCall;
  const won = p.edge === null ? null : youOff ? p.edge === "good" : p.edge === "bad";
  const lost = p.edge === null ? null : youOff ? p.edge === "bad" : p.edge === "good";
  const good =
    p.event === "td" || p.event === "fg_good" || p.event === "first"
      ? youOff
      : p.event === "pick6" || p.event === "scoop6" || p.event === "turnover" || p.event === "downs" || p.event === "fg_miss"
        ? !youOff
        : null;
  return (
    <div key={`${game.poss}-${game.rng}`} className="sd-pop rounded-xl border border-white/10 bg-white/5 p-2 sm:p-3">
      <div className="flex items-center gap-2 sm:gap-3">
        <Face who={p.actor} size={40} />
        <div className="min-w-0 flex-1">
          <div
            className={`font-display text-2xl leading-none tracking-wide sm:text-4xl ${
              good === true ? "text-emerald-400" : good === false ? "text-red-500" : "text-zinc-100"
            }`}
          >
            {p.headline}
          </div>
          <div className="truncate text-[11px] text-zinc-400 sm:text-xs">
            {p.actor.name}
            {p.actor.tag ? ` · ${p.actor.tag}` : ""} vs {p.defender.name}
          </div>
        </div>
        <Face who={p.defender} size={32} ring="ring-white/30" />
      </div>
      <p className="mt-1.5 text-sm leading-snug sm:text-base">
        <span className="font-display tracking-wider text-red-400">Rick:</span> {p.text}
      </p>
      <p className="mt-1 text-[11px] text-zinc-500">
        You called <span className="text-zinc-300">{CALL_NAME[yourCall]}</span> · they called{" "}
        <span className="text-zinc-300">{CALL_NAME[theirCall]}</span>
        {won && <span className="ml-1 font-semibold text-emerald-400">· Called it</span>}
        {lost && <span className="ml-1 font-semibold text-red-400">· Outcoached</span>}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- end

function EndScreen({
  game,
  me,
  opp,
  copied,
  linkText,
  onCopy,
  onRematch,
  onPickAnother,
}: {
  game: Game;
  me: Team;
  opp: Team;
  copied: "idle" | "ok" | "fail";
  linkText: string;
  onCopy: () => void;
  onRematch: () => void;
  onPickAnother: () => void;
}) {
  const [a, b] = game.score;
  const won = a > b;
  const tie = a === b;
  const line = tie
    ? tieVerdict(game.seed, me, opp)
    : won
      ? verdict(game.seed, opp, me, b, a)
      : verdict(game.seed, me, opp, a, b);
  return (
    <div className="sd-pop flex flex-col items-center gap-2 text-center sm:gap-3">
      <div className="font-display text-xl tracking-widest text-zinc-400 sm:text-3xl">Final{inOvertime(game) ? " / OT" : ""}</div>
      <div className="flex w-full max-w-xl items-center justify-center gap-3 sm:gap-6">
        <div className="min-w-0 flex-1 text-right">
          <div className="truncate text-sm font-semibold">{me.manager}</div>
          <div className="hidden truncate text-xs text-zinc-400 sm:block">{me.name}</div>
        </div>
        <div className="font-display text-5xl leading-none tabular-nums sm:text-8xl">
          <span className={won ? "text-emerald-400" : ""}>{a}</span>
          <span className="px-2 text-zinc-600">-</span>
          <span className={!won && !tie ? "text-red-500" : ""}>{b}</span>
        </div>
        <div className="min-w-0 flex-1 text-left">
          <div className="truncate text-sm font-semibold">{opp.manager}</div>
          <div className="hidden truncate text-xs text-zinc-400 sm:block">{opp.name}</div>
        </div>
      </div>
      <div className={`font-display text-2xl tracking-wide sm:text-4xl ${won ? "text-emerald-400" : tie ? "text-zinc-200" : "text-red-500"}`}>
        {won ? "You win" : tie ? "Tie game" : "You lose"}
      </div>
      <p className="max-w-2xl text-sm leading-snug sm:text-lg">
        <span className="font-display tracking-wider text-red-400">Rick:</span> {line}
      </p>
      <div className="flex flex-wrap justify-center gap-1 text-[11px] text-zinc-400">
        {game.drives.map((d, i) => (
          <span key={i} className={`rounded-full px-2 py-0.5 ${d.side === 0 ? "bg-emerald-900/40" : "bg-red-900/40"}`}>
            {d.side === 0 ? "You" : opp.manager}: {d.result}
          </span>
        ))}
      </div>
      <div className="grid w-full max-w-xl grid-cols-1 gap-2 sm:grid-cols-3">
        <button onClick={onRematch} className="min-h-11 rounded-xl bg-red-600 font-display text-xl tracking-wider hover:bg-red-500">
          Rematch
        </button>
        <button onClick={onPickAnother} className="min-h-11 rounded-xl border border-white/20 bg-white/5 font-display text-xl tracking-wider hover:bg-white/10">
          Pick another opponent
        </button>
        <button onClick={onCopy} className="min-h-11 rounded-xl border border-amber-400/60 bg-amber-900/30 font-display text-xl tracking-wider hover:bg-amber-800/40">
          {copied === "ok" ? "Copied!" : "Copy challenge link"}
        </button>
      </div>
      {copied === "fail" && linkText && (
        <input
          readOnly
          value={linkText}
          onFocus={(e) => e.currentTarget.select()}
          className="min-h-10 w-full max-w-xl rounded-lg border border-white/20 bg-zinc-900 px-2 text-xs text-zinc-200"
          aria-label="Challenge link"
        />
      )}
      {copied === "ok" && <p className="text-xs text-zinc-500">Send it to {opp.manager} and let them try to beat {a}-{b}.</p>}
    </div>
  );
}
