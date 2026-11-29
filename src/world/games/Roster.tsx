"use client";

import { useEffect, useRef, useState } from "react";
import type { OverlayProps, Player, Team } from "../types";
import { speak, stopSpeaking } from "../voice";
import Head from "./roster/Head";
import { POS_ORDER, isDefense, ordinal, playerLine, shotLine } from "./roster/lines";

const record = (t: Team) => `${t.wins}-${t.losses}`;
const streakTxt = (s: number) => (s > 0 ? `W${s}` : s < 0 ? `L${-s}` : "–");
const posIdx = (p: Player) => {
  const i = POS_ORDER.indexOf(p.pos);
  return i < 0 ? POS_ORDER.length : i;
};
const byPos = (a: Player, b: Player) => posIdx(a) - posIdx(b) || a.name.localeCompare(b.name);
const displayName = (p: Player) => (isDefense(p) ? `${p.name} D/ST` : p.name);

/** "talk" = roasting his own manager; otherwise the rosterId of the team he's taking a shot at. */
type Topic = "talk" | number;

export default function Roster({ data, team, onClose }: OverlayProps) {
  const teams = data.teams;
  const [teamId, setTeamId] = useState(team.rosterId);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [topic, setTopic] = useState<Topic>("talk");
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [voices, setVoices] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => () => stopSpeaking(), []);

  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    strip.current
      ?.querySelector<HTMLElement>('[aria-current="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [teamId]);

  const sel = teams.find((t) => t.rosterId === teamId) ?? team;
  const player = playerId ? (sel.players.find((p) => p.id === playerId) ?? null) : null;

  const lineFor = (p: Player, t: Topic, n: number) => {
    const target = t === "talk" ? null : teams.find((x) => x.rosterId === t);
    return target ? shotLine(data, sel, p, target, n) : playerLine(data, sel, p, n);
  };
  const line = player ? lineFor(player, topic, counts[String(topic)] ?? 0) : "";

  const say = (text: string, on = voices) => {
    if (on) void speak(text, "player");
  };

  const scrollTop = () => top.current?.scrollIntoView({ block: "start" });

  const openPlayer = (p: Player) => {
    setPlayerId(p.id);
    setTopic("talk");
    setCounts({});
    say(lineFor(p, "talk", 0));
    scrollTop();
  };

  const pickTopic = (t: Topic) => {
    if (!player) return;
    const key = String(t);
    // Re-tapping the current topic is the same as "say more".
    const n = t === topic ? (counts[key] ?? 0) + 1 : (counts[key] ?? 0);
    setTopic(t);
    setCounts({ ...counts, [key]: n });
    say(lineFor(player, t, n));
  };

  const sayMore = () => pickTopic(topic);

  const toggleVoices = () => {
    const on = !voices;
    setVoices(on);
    if (on && line) say(line, true);
    else stopSpeaking();
  };

  const close = () => {
    stopSpeaking();
    onClose();
  };

  const back = () => {
    stopSpeaking();
    setPlayerId(null);
    scrollTop();
  };

  const starters = sel.players.filter((p) => p.starter).sort(byPos);
  const bench = sel.players.filter((p) => !p.starter).sort(byPos);
  const others = [...teams].filter((t) => t.rosterId !== sel.rosterId).sort((a, b) => a.rank - b.rank);

  return (
    <div ref={top} className="relative min-h-full bg-[#070a12] text-zinc-100">
      <style>{`
        @keyframes rs-bob { 0%,100% { transform: rotate(-5deg) } 50% { transform: rotate(5deg) translateY(-3px) } }
        .rs-bob { animation: rs-bob 1.1s ease-in-out infinite; transform-origin: 50% 90%; }
        @keyframes rs-pop { 0% { transform: scale(0.85); opacity: 0 } 60% { transform: scale(1.03); opacity: 1 } 100% { transform: scale(1) } }
        .rs-pop { animation: rs-pop 0.3s ease-out both; }
        .rs-strip { scrollbar-width: thin; }
      `}</style>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-red-950/50 to-transparent sm:h-56"
      />

      <div className="relative mx-auto flex max-w-6xl flex-col gap-2 p-2 sm:gap-3 sm:p-4">
        <header className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-2xl leading-none tracking-wide lg:text-4xl">
              The <span className="text-red-500">Clubhouse</span>
            </h2>
            <p className="hidden text-xs text-zinc-400 sm:block">
              Every real roster · tap anyone and he&apos;ll tell you exactly what he thinks of his manager
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={toggleVoices}
              aria-pressed={voices}
              className={`min-h-10 rounded-lg border px-3 text-sm font-semibold ${
                voices ? "border-red-500 bg-red-600 text-white" : "border-white/20 bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
            >
              {voices ? "🔊 Voices" : "🔇 Voices"}
            </button>
            <button
              onClick={close}
              className="min-h-10 rounded-lg border border-white/20 bg-white/5 px-3 text-sm font-semibold hover:bg-white/10"
            >
              Close ✕
            </button>
          </div>
        </header>

        {/* team switcher */}
        <nav aria-label="Teams" className="rs-strip -mx-2 overflow-x-auto px-2 pb-1 sm:mx-0 sm:px-0">
          <div ref={strip} className="flex gap-2 lg:grid lg:grid-cols-6">
            {[...teams]
              .sort((a, b) => a.rank - b.rank)
              .map((t) => {
                const on = t.rosterId === sel.rosterId;
                return (
                  <button
                    key={t.rosterId}
                    onClick={() => {
                      stopSpeaking();
                      setTeamId(t.rosterId);
                      setPlayerId(null);
                    }}
                    aria-current={on}
                    className={`flex min-h-12 w-40 shrink-0 items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition lg:w-auto lg:min-w-0 ${
                      on ? "border-red-500 bg-red-950/60" : "border-white/10 bg-white/5 hover:border-white/30"
                    }`}
                  >
                    <Head src={t.avatar} name={t.manager} size={30} ring={on ? "ring-red-500" : "ring-white/20"} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold leading-tight">{t.name}</span>
                      <span className="block truncate text-[11px] leading-tight text-zinc-400">
                        {t.manager} · {record(t)}
                      </span>
                    </span>
                  </button>
                );
              })}
          </div>
        </nav>

        {/* selected team */}
        <section className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-2 sm:p-3">
          <Head src={sel.avatar} name={sel.manager} size={44} ring="ring-red-500/70" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-display text-xl leading-none tracking-wide sm:text-3xl">{sel.name}</div>
            <div className="mt-0.5 truncate text-xs text-zinc-400 sm:text-sm">
              Managed by <span className="font-semibold text-zinc-200">{sel.manager}</span>
            </div>
          </div>
          <div className="grid shrink-0 grid-cols-3 gap-2 text-center sm:gap-4">
            <Stat label="Record" value={record(sel)} />
            <Stat label="Rank" value={ordinal(sel.rank)} />
            <Stat
              label="Streak"
              value={streakTxt(sel.streak)}
              tone={sel.streak > 0 ? "text-emerald-400" : sel.streak < 0 ? "text-red-400" : ""}
            />
          </div>
        </section>

        {player ? (
          <Talk
            key={`${sel.rosterId}:${player.id}`}
            player={player}
            team={sel}
            others={others}
            line={line}
            topic={topic}
            onMore={sayMore}
            onTopic={pickTopic}
            onBack={back}
          />
        ) : (
          <>
            <Group title="Starters" count={starters.length} players={starters} onPick={openPlayer} />
            <Group title="Bench" count={bench.length} players={bench} onPick={openPlayer} />
            <p className="pb-2 text-xs text-zinc-500">
              Rosters, lineups, records and roster moves are real and come from Sleeper. Everything the players say is made up.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[9px] uppercase tracking-wider text-zinc-500 sm:text-[10px]">{label}</div>
      <div className={`font-display text-lg leading-none sm:text-2xl ${tone}`}>{value}</div>
    </div>
  );
}

function Group({
  title,
  count,
  players,
  onPick,
}: {
  title: string;
  count: number;
  players: Player[];
  onPick: (p: Player) => void;
}) {
  if (!players.length) return null;
  return (
    <section>
      <h3 className="mb-1.5 flex items-baseline gap-2 font-display text-lg leading-none tracking-wider text-zinc-300 sm:text-2xl">
        {title} <span className="text-sm text-zinc-500">{count}</span>
      </h3>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-2 lg:grid-cols-5">
        {players.map((p) => (
          <button
            key={p.id}
            onClick={() => onPick(p)}
            className="group flex min-h-16 min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-white/5 p-1.5 text-left transition hover:border-red-500 hover:bg-red-950/40 sm:p-2"
          >
            <Head src={p.headshot} name={p.name} logo={isDefense(p)} size={44} ring="ring-white/40" />
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-[13px] font-semibold leading-tight sm:text-sm">{displayName(p)}</span>
              <span className="mt-0.5 flex items-center gap-1 text-[11px] text-zinc-400">
                <span className="font-semibold text-zinc-300">{p.pos}</span>
                <span className="truncate">· {p.nfl ?? "FA"}</span>
                <span
                  className={`ml-auto shrink-0 rounded px-1 text-[9px] font-bold uppercase tracking-wider ${
                    p.starter ? "bg-emerald-900/70 text-emerald-200" : "bg-zinc-800 text-zinc-400"
                  }`}
                >
                  {p.starter ? "Start" : "Bench"}
                </span>
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function Talk({
  player,
  team,
  others,
  line,
  topic,
  onMore,
  onTopic,
  onBack,
}: {
  player: Player;
  team: Team;
  others: Team[];
  line: string;
  topic: Topic;
  onMore: () => void;
  onTopic: (t: Topic) => void;
  onBack: () => void;
}) {
  const target = topic === "talk" ? null : others.find((t) => t.rosterId === topic);
  const chip = (on: boolean) =>
    `min-h-10 max-w-full rounded-lg border px-2.5 py-1 text-left text-xs leading-tight transition ${
      on ? "border-red-500 bg-red-600 text-white" : "border-white/15 bg-white/5 text-zinc-200 hover:border-red-500/70"
    }`;
  return (
    <section className="flex flex-col gap-3">
      <button onClick={onBack} className="min-h-10 self-start rounded-lg px-1 text-sm font-semibold text-zinc-300 hover:text-white">
        ← Back to the roster
      </button>

      <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start sm:gap-6">
        <div className="flex w-full shrink-0 items-center gap-3 sm:w-auto sm:flex-col sm:gap-2">
          <Head
            src={player.headshot}
            name={player.name}
            logo={isDefense(player)}
            size={96}
            ring="ring-red-500"
            className="rs-bob sm:h-[200px]! sm:w-[200px]!"
          />
          <div className="min-w-0 sm:text-center">
            <div className="font-display text-2xl leading-none tracking-wide sm:text-3xl">{displayName(player)}</div>
            <div className="mt-1 text-xs text-zinc-400">
              {player.pos} · {player.nfl ?? "FA"} ·{" "}
              <span className={player.starter ? "text-emerald-300" : "text-zinc-300"}>
                {player.starter ? "Starter" : "Bench"}
              </span>{" "}
              for {team.manager}
            </div>
          </div>
        </div>

        <div className="flex w-full min-w-0 flex-1 flex-col gap-3">
          <div className="relative">
            <div
              aria-hidden
              className="absolute -top-2 left-10 h-4 w-4 rotate-45 bg-white sm:left-0 sm:top-8 sm:-translate-x-1/2"
            />
            <blockquote
              key={line}
              aria-live="polite"
              className="rs-pop relative rounded-2xl bg-white px-4 py-3 text-base font-semibold leading-snug text-zinc-900 shadow-xl shadow-black/40 sm:px-5 sm:py-4 sm:text-xl"
            >
              {target && (
                <span className="mb-1 block text-[10px] font-bold uppercase tracking-widest text-red-600">
                  On {target.manager}
                </span>
              )}
              “{line}”
            </blockquote>
          </div>

          <button
            onClick={onMore}
            className="min-h-12 rounded-xl bg-red-600 px-4 font-display text-xl leading-none tracking-wider hover:bg-red-500"
          >
            Say more
          </button>

          <div>
            <div className="mb-1.5 font-display text-base leading-none tracking-wider text-zinc-300 sm:text-lg">
              Talk shit about…
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button onClick={() => onTopic("talk")} className={chip(topic === "talk")}>
                <span className="font-semibold">His own manager</span>
                <span className="block text-[10px] opacity-70">{team.manager}</span>
              </button>
              {others.map((t) => (
                <button key={t.rosterId} onClick={() => onTopic(t.rosterId)} className={chip(topic === t.rosterId)}>
                  <span className="font-semibold">{t.manager}</span>
                  <span className="block text-[10px] opacity-70">
                    {record(t)} · {ordinal(t.rank)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
