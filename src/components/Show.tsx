"use client";

import { useEffect, useState } from "react";
import { CAST, EPISODE, type Who } from "@/data/episode";
import { Scene } from "./Scenes";

const SEGMENTS = EPISODE.segments;
const TOTAL = SEGMENTS.reduce((n, s) => n + s.lines.length, 0);

const VOICE: Record<Who, { pitch: number; rate: number; prefer: RegExp }> = {
  rick: { pitch: 0.6, rate: 1.2, prefer: /fred|daniel|david|male|alex/i },
  kevin: { pitch: 1.0, rate: 0.92, prefer: /alex|mark|aaron|arthur|google us english/i },
  deb: { pitch: 1.25, rate: 1.05, prefer: /samantha|zira|karen|victoria|female|ava/i },
};

function pickVoice(who: Who) {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
  if (!voices.length) return null;
  return (
    voices.find((v) => VOICE[who].prefer.test(v.name)) ??
    voices[(who === "rick" ? 0 : who === "kevin" ? 1 : 2) % voices.length]
  );
}

type Pos = { s: number; l: number };

function step(p: Pos, dir: 1 | -1): Pos | null {
  if (dir === 1) {
    if (p.l + 1 < SEGMENTS[p.s].lines.length) return { s: p.s, l: p.l + 1 };
    if (p.s + 1 < SEGMENTS.length) return { s: p.s + 1, l: 0 };
    return null;
  }
  if (p.l > 0) return { s: p.s, l: p.l - 1 };
  if (p.s > 0) return { s: p.s - 1, l: SEGMENTS[p.s - 1].lines.length - 1 };
  return null;
}

export default function Show() {
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState(true);
  const [pos, setPos] = useState<Pos>({ s: 0, l: 0 });

  const segment = SEGMENTS[pos.s];
  const line = segment.lines[pos.l];
  const cast = CAST[line.who];
  const index = SEGMENTS.slice(0, pos.s).reduce((n, s) => n + s.lines.length, 0) + pos.l;
  const atEnd = step(pos, 1) === null;

  useEffect(() => {
    if (!playing) return;
    let finished = false;
    const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
    const done = () => {
      if (finished) return;
      finished = true;
      const next = step(pos, 1);
      if (next) setPos(next);
      else setPlaying(false);
    };
    let timer: ReturnType<typeof setTimeout>;
    if (sound && synth) {
      const u = new SpeechSynthesisUtterance(line.text.toLowerCase());
      const v = pickVoice(line.who);
      if (v) u.voice = v;
      u.pitch = VOICE[line.who].pitch;
      u.rate = VOICE[line.who].rate;
      u.onend = () => setTimeout(done, 250);
      u.onerror = done;
      synth.speak(u);
      timer = setTimeout(done, 4000 + line.text.length * 120);
    } else {
      timer = setTimeout(done, 1500 + line.text.length * 55);
    }
    return () => {
      finished = true;
      clearTimeout(timer);
      synth?.cancel();
    };
  }, [playing, pos, sound, line]);

  const start = () => {
    setPos({ s: 0, l: 0 });
    setStarted(true);
    setPlaying(true);
  };
  const jump = (p: Pos | null) => p && setPos(p);
  const btn =
    "rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm font-medium hover:bg-white/10 disabled:opacity-40";

  return (
    <div>
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-black">
        <div key={pos.s} className="cut-in h-full w-full">
          <Scene setting={segment.setting} speaker={started && playing ? line.who : ("none" as Who)} screen={segment.screen} />
        </div>

        <div className="pointer-events-none absolute left-[2%] top-[3%] flex items-center gap-2">
          <span className="font-display rounded bg-red-600 px-2 py-0.5 text-sm tracking-widest sm:text-lg">Live</span>
          <span className="font-display rounded bg-black/70 px-2 py-0.5 text-sm tracking-wider sm:text-lg">{segment.location}</span>
        </div>

        {started && (
          <div key={`${pos.s}-${pos.l}`} className="line-in pointer-events-none absolute inset-x-[2%] bottom-[3%] hidden sm:block">
            <div className="font-display inline-block rounded-t-md px-3 py-0.5 text-sm tracking-wider sm:text-xl" style={{ background: cast.color }}>
              {cast.name} <span className="opacity-70">· {cast.role}</span>
            </div>
            <div className="rounded-b-md rounded-tr-md bg-black/85 px-3 py-2 text-sm font-semibold leading-snug sm:px-4 sm:py-3 sm:text-xl">
              {line.text}
            </div>
          </div>
        )}

        {!started && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 p-4 text-center">
            <div className="font-display text-sm tracking-[0.3em] text-red-500 sm:text-base">
              The {EPISODE.league} Report · Week {EPISODE.week}
            </div>
            <div className="font-display text-5xl leading-none sm:text-8xl">“{EPISODE.title}”</div>
            <button
              onClick={start}
              className="font-display mt-2 rounded-full bg-red-600 px-8 py-3 text-2xl tracking-widest hover:bg-red-500"
            >
              ▶ Play episode
            </button>
            <div className="text-xs text-zinc-400">Sound on. Extremely explicit. Made for the league only.</div>
          </div>
        )}
      </div>

      {started && (
        <div key={`m-${pos.s}-${pos.l}`} className="line-in mt-3 min-h-28 sm:hidden">
          <div className="font-display inline-block rounded-t-md px-3 py-0.5 tracking-wider" style={{ background: cast.color }}>
            {cast.name} <span className="opacity-70">· {cast.role}</span>
          </div>
          <div className="rounded-b-md rounded-tr-md bg-white/10 px-3 py-2 font-semibold leading-snug">{line.text}</div>
        </div>
      )}

      <div className="mt-3 h-1.5 rounded-full bg-white/10">
        <div className="h-1.5 rounded-full bg-red-600 transition-all" style={{ width: `${((index + (started ? 1 : 0)) / TOTAL) * 100}%` }} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button className={btn} disabled={!started} onClick={() => jump(step(pos, -1))}>← Back</button>
        <button
          className={`${btn} min-w-24`}
          onClick={() => {
            if (!started || (atEnd && !playing)) start();
            else setPlaying(!playing);
          }}
        >
          {!started ? "Play" : playing ? "Pause" : atEnd ? "Replay" : "Play"}
        </button>
        <button className={btn} disabled={!started || atEnd} onClick={() => jump(step(pos, 1))}>Next →</button>
        <button className={btn} onClick={() => setSound(!sound)} aria-pressed={sound}>
          Voices: {sound ? "on" : "off"}
        </button>
      </div>

      <ol className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {SEGMENTS.map((s, i) => (
          <li key={i} className="min-w-0">
            <button
              onClick={() => {
                setPos({ s: i, l: 0 });
                setStarted(true);
                setPlaying(true);
              }}
              className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${
                started && i === pos.s ? "border-red-500 bg-red-950/50" : "border-white/10 bg-white/5 hover:bg-white/10"
              }`}
            >
              <span className="font-mono text-xs text-zinc-500">{String(i + 1).padStart(2, "0")}</span>{" "}
              <span className="font-semibold">{s.location}</span>
              <span className="block truncate text-xs text-zinc-400">{s.lines[0].text}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
