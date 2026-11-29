"use client";

import { useState } from "react";
import { Character, cast } from "../../Character";
import type { Mood } from "../../types";
import { CROWD_LINE, type Crowd } from "./bank";
import { REPORTERS, type Reporter } from "./reporters";

/** Crowd reaction -> how the press corps reacts. */
const CROWD_MOOD: Record<Crowd, Mood> = {
  gasp: "panic",
  laugh: "happy",
  clap: "happy",
  boo: "angry",
  groan: "sad",
  silence: "neutral",
};

/** The visible window onto a full-body character: head to just above the waist. */
const TOP = -278;
const CUT = -118;
const VIEW_W = 112;

function PressMember({ r, index, active, mood }: { r: Reporter; index: number; active: boolean; mood: Mood }) {
  // Left half of the room faces right, right half faces left: everyone looks at the podium.
  const flip = index >= REPORTERS.length / 2;
  const s = r.scale;
  return (
    <svg viewBox={`${-VIEW_W / 2} ${TOP} ${VIEW_W} ${CUT - TOP}`} className="h-full w-auto" aria-hidden>
      <g
        data-talk={active ? "1" : undefined}
        style={{ transform: `translateY(${active ? -10 : 0}px)`, transition: "transform 300ms ease-out" }}
      >
        {/* scale about the bottom of the window so the head stays in frame */}
        <g transform={`translate(0 ${CUT}) scale(${flip ? -s : s} ${s}) translate(0 ${-CUT})`}>
          <Character look={cast(r.art)} mood={mood} />
        </g>
      </g>
    </svg>
  );
}

function Camera({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 60 90" className={className} aria-hidden>
      <path d="M30 40 L12 90 M30 40 L48 90 M30 40 L30 90" stroke="#0f172a" strokeWidth="3" />
      <rect x="10" y="18" width="38" height="24" rx="3" fill="#111827" />
      <rect x="46" y="23" width="10" height="14" rx="2" fill="#1f2937" />
      <circle cx="51" cy="30" r="3.5" fill="#0ea5e9" opacity="0.5" />
      <circle cx="16" cy="23" r="2" fill="#dc2626" className="blink" />
    </svg>
  );
}

export default function Scene({
  active,
  flashKey,
  shock,
  crowdLine,
  manager,
}: {
  active: number | null;
  flashKey: number;
  shock: boolean;
  crowdLine: string | null;
  manager: string;
}) {
  const [artOk, setArtOk] = useState(true);
  const reacting = crowdLine !== null;
  const crowd = reacting ? (Object.keys(CROWD_LINE) as Crowd[]).find((c) => CROWD_LINE[c] === crowdLine) : undefined;
  const crowdMood: Mood = shock ? "panic" : crowd ? CROWD_MOOD[crowd] : "neutral";
  return (
    <div className="relative h-[104px] w-full overflow-hidden border-b border-white/10 bg-gradient-to-b from-[#121a33] via-[#0c1226] to-[#070a12] sm:h-[160px] lg:h-[210px]">
      {artOk && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/art/press.jpg"
          alt=""
          onError={() => setArtOk(false)}
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
      )}
      {/* sponsor wall */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 flex h-1/2 flex-wrap content-start justify-center gap-x-6 gap-y-1 overflow-hidden px-4 pt-2 opacity-[0.12]">
        {Array.from({ length: 24 }, (_, i) => (
          <span key={i} className="font-display text-sm tracking-widest text-white sm:text-xl">
            {i % 2 ? "Press Room" : "Little Jerusalem"}
          </span>
        ))}
      </div>
      <Camera className="absolute left-[3%] top-[8%] h-1/2 opacity-80" />
      <Camera className="absolute right-[3%] top-[8%] h-1/2 -scale-x-100 opacity-80" />

      {/* reporters, seen from the waist up over the front-row rail */}
      <div className="absolute inset-x-[5%] bottom-[14%] flex h-[66%] items-end justify-between sm:inset-x-[8%]">
        {REPORTERS.map((r, i) => {
          const on = active === i;
          // The jabber (react phase) looks pleased with themselves unless the room is in shock.
          const mood: Mood = on ? (reacting && !shock ? "smug" : crowdMood) : crowdMood;
          return (
            <div
              key={r.name}
              className={`relative h-full origin-bottom transition-all duration-300 ${
                on ? "z-10 scale-110" : active === null ? "" : "opacity-60 saturate-50"
              }`}
            >
              <PressMember r={r} index={i} active={on} mood={mood} />
              {on && (
                <span
                  className="pc-in absolute bottom-[15%] left-1/2 max-w-[120%] -translate-x-1/2 truncate whitespace-nowrap rounded-sm px-1 text-[8px] font-bold uppercase leading-[1.5] tracking-wider text-black shadow sm:px-1.5 sm:text-[10px]"
                  style={{ background: r.badge }}
                >
                  {r.name.split(" ")[0]}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {/* front-row rail hides where the reporters are cropped */}
      <div className="absolute inset-x-0 bottom-0 h-[14%] border-t border-white/15 bg-gradient-to-b from-[#1a1f2e] to-[#07090f]" />

      {/* flashes */}
      {flashKey > 0 && (
        <div key={flashKey} className="pointer-events-none absolute inset-0">
          <div className="pc-flash absolute inset-0 bg-white" />
          {[12, 31, 50, 69, 88].map((x, i) => (
            <div
              key={x}
              className="pc-pop absolute h-10 w-10 rounded-full bg-white blur-[2px] sm:h-16 sm:w-16"
              style={{ left: `${x}%`, top: `${22 + (i % 2) * 18}%`, animationDelay: `${i * 90}ms` }}
            />
          ))}
        </div>
      )}

      {/* crowd reaction */}
      {crowdLine && (
        <div key={`${flashKey}-c`} className="pc-crowd pointer-events-none absolute inset-x-0 top-[6%] text-center">
          <span className="font-display rounded bg-black/70 px-3 py-0.5 text-lg tracking-wide text-amber-300 sm:text-3xl">
            {crowdLine}
          </span>
        </div>
      )}

      {/* the podium (your view from behind it) */}
      <div className="absolute bottom-0 left-1/2 flex h-[22%] w-[52%] -translate-x-1/2 items-center justify-center rounded-t-md border-t-2 border-red-600 bg-gradient-to-b from-[#3b2414] to-[#1c1009] shadow-[0_-8px_30px_rgba(0,0,0,0.6)]">
        <span className="font-display truncate px-2 text-[10px] tracking-[0.2em] text-amber-200/80 sm:text-sm">
          GM {manager}
        </span>
        <div className="absolute -top-[70%] left-[38%] h-[80%] w-[3px] origin-bottom rotate-[-10deg] bg-zinc-500">
          <div className="absolute -left-[4px] -top-2 h-3 w-[11px] rounded-full bg-zinc-800 sm:h-4" />
        </div>
        <div className="absolute -top-[70%] right-[38%] h-[80%] w-[3px] origin-bottom rotate-[10deg] bg-zinc-500">
          <div className="absolute -left-[4px] -top-2 h-3 w-[11px] rounded-full bg-zinc-800 sm:h-4" />
        </div>
      </div>
    </div>
  );
}
