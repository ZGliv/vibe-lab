"use client";

import { useEffect, useRef, useState } from "react";
import type { Story, Team } from "@/lib/league";

const HW = 140;
const HH = 70;
const X0 = 440;
const Y0 = 150;
const COLS = 5;
const ROWS = 3;
const VIEW_W = 1160;
const VIEW_H = 690;

const PALETTE = [
  ["#ef4444", "#991b1b"],
  ["#3b82f6", "#1e3a8a"],
  ["#f59e0b", "#92400e"],
  ["#10b981", "#065f46"],
  ["#a855f7", "#581c87"],
  ["#ec4899", "#831843"],
  ["#06b6d4", "#155e75"],
  ["#f97316", "#9a3412"],
  ["#84cc16", "#3f6212"],
  ["#6366f1", "#312e81"],
  ["#14b8a6", "#134e4a"],
  ["#eab308", "#854d0e"],
];

const cx = (c: number, r: number) => X0 + (c - r) * HW;
const cy = (c: number, r: number) => Y0 + (c + r) * HH;
const diamond = (s = 1) =>
  `0,${-HH * s} ${HW * s},0 0,${HH * s} ${-HW * s},0`;

type Cell = { c: number; r: number };
const OFFICE: Cell = { c: 2, r: 1 };
const POND: Cell = { c: 4, r: 0 };
const PARK: Cell = { c: 0, r: 2 };
const same = (a: Cell, b: Cell) => a.c === b.c && a.r === b.r;

const TEAM_CELLS: Cell[] = [];
for (let r = 0; r < ROWS; r++)
  for (let c = 0; c < COLS; c++) {
    const cell = { c, r };
    if (!same(cell, OFFICE) && !same(cell, POND) && !same(cell, PARK))
      TEAM_CELLS.push(cell);
  }

function Peg({ x, y, color, delay = 0, children }: {
  x: number; y: number; color: string; delay?: number; children?: React.ReactNode;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="bob" style={{ animationDelay: `${delay}s` }}>
        <rect x={-3} y={-9} width={6} height={9} rx={2.5} fill={color} />
        <circle cx={0} cy={-12} r={3.2} fill="#f5d0a9" />
        {children}
      </g>
    </g>
  );
}

function Tree({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx={0} cy={1} rx={9} ry={3.5} fill="#000" opacity={0.18} />
      <rect x={-1.5} y={-8} width={3} height={9} fill="#7c4a21" />
      <circle cx={0} cy={-14} r={9} fill="#15803d" />
      <circle cx={-3} cy={-17} r={5} fill="#22c55e" />
    </g>
  );
}

function Truck({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx={0} cy={2} rx={22} ry={4} fill="#000" opacity={0.25} />
      <rect x={-20} y={-17} width={28} height={16} rx={1.5} fill="#fafafa" stroke="#1f2937" strokeWidth={0.8} />
      <rect x={8} y={-12} width={11} height={11} rx={2} fill="#f97316" stroke="#1f2937" strokeWidth={0.8} />
      <rect x={12} y={-10} width={5} height={4} fill="#bae6fd" />
      <text x={-6} y={-6.5} fontSize={6} fontWeight={800} textAnchor="middle" fill="#1f2937">OMAHA</text>
      <circle cx={-12} cy={0} r={3} fill="#111827" />
      <circle cx={12} cy={0} r={3} fill="#111827" />
    </g>
  );
}

function NewsVan({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx={0} cy={2} rx={20} ry={4} fill="#000" opacity={0.25} />
      <rect x={-17} y={-15} width={34} height={14} rx={3} fill="#f8fafc" stroke="#1f2937" strokeWidth={0.8} />
      <rect x={-17} y={-9} width={34} height={5} fill="#dc2626" />
      <text x={0} y={-4.8} fontSize={5.5} fontWeight={800} textAnchor="middle" fill="#fff">NEWS</text>
      <rect x={8} y={-13} width={7} height={4} fill="#bae6fd" />
      <line x1={-8} y1={-15} x2={-8} y2={-24} stroke="#1f2937" strokeWidth={1} />
      <path d="M-14,-27 A7,7 0 0 0 -2,-27" fill="none" stroke="#1f2937" strokeWidth={1.4} />
      <circle className="blink" cx={-8} cy={-25} r={2} fill="#ef4444" />
      <circle cx={-10} cy={0} r={3} fill="#111827" />
      <circle cx={10} cy={0} r={3} fill="#111827" />
    </g>
  );
}

function Burst({ x, y, color, delay }: { x: number; y: number; color: string; delay: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="burst" style={{ animationDelay: `${delay}s` }}>
        {Array.from({ length: 10 }, (_, i) => (
          <line key={i} x1={0} y1={-4} x2={0} y2={-15} stroke={color} strokeWidth={2} strokeLinecap="round" transform={`rotate(${i * 36})`} />
        ))}
      </g>
    </g>
  );
}

function Flame({ x, y, s, delay }: { x: number; y: number; s: number; delay: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="flame" style={{ animationDelay: `${delay}s` }}>
        <path d="M0,0 C-11,-9 -6,-20 0,-34 C6,-20 11,-9 0,0Z" fill="#f97316" />
        <path d="M0,0 C-6,-6 -3,-13 0,-21 C3,-13 6,-6 0,0Z" fill="#fde047" />
      </g>
    </g>
  );
}

function Stadium({ team, color, dark, selected }: {
  team: Team; color: string; dark: string; selected: boolean;
}) {
  const fx = team.effects;
  const stands = fx.fire ? "#57534e" : color;
  const wall = fx.fire ? "#292524" : dark;
  const label = team.name.length > 17 ? `${team.name.slice(0, 16)}…` : team.name;
  const record = `${team.wins}-${team.losses}`;
  const w = (label.length + record.length + 1) * 5.9 + 18;

  return (
    <>
      <polygon points={diamond(0.9)} fill={selected ? "#86efac" : "#4ade80"} stroke={selected ? "#fde047" : "#16a34a"} strokeWidth={selected ? 3 : 1} />
      <ellipse cx={0} cy={12} rx={78} ry={38} fill="#000" opacity={0.2} />

      {fx.newsVan && <NewsVan x={-112} y={-2} />}

      <path d="M-70,-24 L-70,8 A70,35 0 0 0 70,8 L70,-24 Z" fill={wall} />
      <path d="M-70,-10 A70,35 0 0 0 70,-10" fill="none" stroke={stands} strokeWidth={3} opacity={0.6} />
      <ellipse cx={0} cy={-24} rx={70} ry={35} fill={stands} />
      <ellipse cx={0} cy={-24} rx={61} ry={30.5} fill="none" stroke="#fff" strokeWidth={5} strokeDasharray="3 4" opacity={0.55} />
      <ellipse cx={0} cy={-22} rx={48} ry={24} fill={fx.fire ? "#44403c" : "#16a34a"} />
      {!fx.fire && (
        <g stroke="#fff" strokeWidth={1} opacity={0.7}>
          <line x1={-24} y1={-34} x2={-24} y2={-10} />
          <line x1={0} y1={-46} x2={0} y2={2} />
          <line x1={24} y1={-34} x2={24} y2={-10} />
        </g>
      )}

      {[-58, 58].map((x) => (
        <g key={x}>
          <line x1={x} y1={-34} x2={x} y2={-72} stroke="#334155" strokeWidth={2.5} />
          <rect x={x - 8} y={-79} width={16} height={8} rx={2} fill={fx.fire ? "#57534e" : "#fef9c3"} stroke="#334155" strokeWidth={1} />
        </g>
      ))}

      {fx.bunting &&
        [-48, -24, 0, 24, 48].map((x, i) => (
          <path key={x} d={`M${x},${-58 + Math.abs(x) / 8} l0,-13 l10,4 l-10,4`} fill={i % 2 ? "#fde047" : "#fff"} stroke="#334155" strokeWidth={0.6} />
        ))}

      {fx.fire && (
        <>
          {[0, 1, 2].map((i) => (
            <circle key={i} className="smoke" style={{ animationDelay: `${i * 1.1}s` }} cx={-14 + i * 14} cy={-58} r={11} fill="#78716c" />
          ))}
          <Flame x={-40} y={-20} s={0.9} delay={0} />
          <Flame x={-14} y={-26} s={1.3} delay={0.25} />
          <Flame x={14} y={-24} s={1.1} delay={0.1} />
          <Flame x={40} y={-18} s={0.8} delay={0.35} />
        </>
      )}

      {fx.fireworks && (
        <>
          <Burst x={-46} y={-104} color="#fde047" delay={0} />
          <Burst x={6} y={-122} color="#f472b6" delay={0.7} />
          <Burst x={50} y={-100} color="#7dd3fc" delay={1.3} />
        </>
      )}

      {fx.trucks && <Truck x={112} y={-5} />}

      {fx.protest &&
        [[-104, 17], [-90, 24], [-76, 31], [-62, 38]].map(([x, y], i) => (
          <Peg key={i} x={x} y={y} color={["#1d4ed8", "#be123c", "#7c3aed", "#0f766e"][i]} delay={i * 0.18}>
            <line x1={3} y1={-6} x2={3} y2={-22} stroke="#1f2937" strokeWidth={1} />
            <rect x={-6} y={-31} width={i === 1 ? 26 : 16} height={10} rx={1} fill={i % 2 ? "#fff" : "#fde047"} stroke="#1f2937" strokeWidth={0.7} />
            {i === 1 && <text x={7} y={-23.3} fontSize={6.5} fontWeight={900} textAnchor="middle" fill="#b91c1c">FIRE GM</text>}
          </Peg>
        ))}

      {fx.suitcases &&
        [[62, 38], [76, 31], [90, 24], [104, 17]].map(([x, y], i) => (
          <Peg key={i} x={x} y={y} color={["#475569", "#b45309", "#0369a1", "#4d7c0f"][i]} delay={i * 0.22}>
            <rect x={4} y={-6} width={6} height={6} rx={1} fill="#92400e" stroke="#451a03" strokeWidth={0.6} />
          </Peg>
        ))}

      {fx.statue && (
        <g transform="translate(0 60)">
          <rect x={-7} y={-8} width={14} height={8} fill="#d6d3d1" stroke="#78716c" strokeWidth={0.7} />
          <rect x={-3.5} y={-20} width={7} height={12} rx={3} fill="#facc15" stroke="#a16207" strokeWidth={0.7} />
          <circle cx={0} cy={-24} r={4} fill="#facc15" stroke="#a16207" strokeWidth={0.7} />
          <line x1={3} y1={-17} x2={9} y2={-27} stroke="#facc15" strokeWidth={2.4} strokeLinecap="round" />
        </g>
      )}

      {!fx.suitcases && !fx.trucks && <Tree x={108} y={4} s={0.9} />}
      {!fx.protest && !fx.newsVan && <Tree x={-108} y={4} s={0.8} />}

      <g transform="translate(0 30)">
        <rect x={-w / 2} y={-9} width={w} height={18} rx={4} fill="#0b0f1a" stroke={color} strokeWidth={2} />
        <text x={-w / 2 + 8} y={4} fontSize={10.5} fontWeight={700} fill="#fff">{label}</text>
        <text x={w / 2 - 8} y={4} fontSize={10.5} fontWeight={700} textAnchor="end" fill={color}>{record}</text>
      </g>
    </>
  );
}

function Office() {
  const a = 60;
  const b = 30;
  const h = 50;
  return (
    <>
      <polygon points={diamond(0.9)} fill="#cbd5e1" stroke="#94a3b8" strokeWidth={1} />
      <ellipse cx={0} cy={8} rx={66} ry={30} fill="#000" opacity={0.18} />
      <polygon points={`${-a},${-h} 0,${-h + b} 0,${b} ${-a},0`} fill="#cbd2dc" />
      <polygon points={`${a},${-h} 0,${-h + b} 0,${b} ${a},0`} fill="#eef1f5" />
      <polygon points={`0,${-h - b} ${a},${-h} 0,${-h + b} ${-a},${-h}`} fill="#f8fafc" stroke="#cbd5e1" strokeWidth={1} />
      {[10, 22, 34, 46].map((x) => (
        <g key={x}>
          <line x1={x} y1={-h + b - x / 2 + 4} x2={x} y2={b - x / 2 - 2} stroke="#fff" strokeWidth={5} />
          <line x1={-x} y1={-h + b - x / 2 + 4} x2={-x} y2={b - x / 2 - 2} stroke="#e2e8f0" strokeWidth={5} />
        </g>
      ))}
      <polygon points="24,2 34,-3 34,13 24,18" fill="#78350f" />
      <path d={`M-20,${-h} A20,20 0 0 1 20,${-h} Z`} fill="#fbbf24" stroke="#b45309" strokeWidth={1} />
      <ellipse cx={0} cy={-h} rx={20} ry={7} fill="#f59e0b" />
      <line x1={0} y1={-h - 20} x2={0} y2={-h - 40} stroke="#334155" strokeWidth={1.5} />
      <path d={`M0,${-h - 40} l14,5 l-14,5`} fill="#dc2626" />
      <g transform={`translate(0 ${b + 14})`}>
        <rect x={-48} y={-9} width={96} height={18} rx={4} fill="#0b0f1a" stroke="#fbbf24" strokeWidth={2} />
        <text x={0} y={4} fontSize={10.5} fontWeight={800} textAnchor="middle" fill="#fbbf24" letterSpacing={1}>LEAGUE OFFICE</text>
      </g>
    </>
  );
}

function Pond() {
  return (
    <>
      <polygon points={diamond(0.9)} fill="#4ade80" stroke="#16a34a" strokeWidth={1} />
      <ellipse cx={-6} cy={4} rx={66} ry={30} fill="#38bdf8" stroke="#0284c7" strokeWidth={2} />
      <ellipse cx={-24} cy={-4} rx={20} ry={6} fill="#bae6fd" opacity={0.7} />
      <Tree x={74} y={-8} />
      <Tree x={-86} y={-6} s={0.85} />
      <Tree x={20} y={-44} s={0.8} />
    </>
  );
}

function Park() {
  return (
    <>
      <polygon points={diamond(0.9)} fill="#4ade80" stroke="#16a34a" strokeWidth={1} />
      {[[-70, 0], [-40, -18], [-36, 20], [-4, -34], [0, 2], [4, 38], [34, -16], [40, 18], [72, 0]].map(([x, y], i) => (
        <Tree key={i} x={x} y={y} s={0.85 + (i % 3) * 0.12} />
      ))}
    </>
  );
}

export default function Town({ teams, stories }: { teams: Team[]; stories: Story[] }) {
  const sorted = [...teams].sort((a, b) => a.rosterId - b.rosterId);
  const hottest = [...teams].sort((a, b) => a.approval - b.approval)[0];
  const [selectedId, setSelectedId] = useState(hottest?.rosterId);
  const selected = teams.find((t) => t.rosterId === selectedId) ?? hottest;
  const scroller = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const select = (id: number) => {
    setSelectedId(id);
    if (window.innerWidth < 1024)
      panel.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, []);
  const colorOf = (t: Team) => PALETTE[(t.rosterId - 1) % PALETTE.length];

  const tiles = [
    { cell: OFFICE, kind: "office" as const },
    { cell: POND, kind: "pond" as const },
    { cell: PARK, kind: "park" as const },
    ...sorted.slice(0, TEAM_CELLS.length).map((team, i) => ({
      cell: TEAM_CELLS[i],
      kind: "team" as const,
      team,
    })),
  ].sort((p, q) => p.cell.c + p.cell.r - (q.cell.c + q.cell.r));

  const top = `${cx(0, 0)},${cy(0, 0) - HH}`;
  const right = `${cx(COLS - 1, 0) + HW},${cy(COLS - 1, 0)}`;
  const bottom = `${cx(COLS - 1, ROWS - 1)},${cy(COLS - 1, ROWS - 1) + HH}`;
  const left = `${cx(0, ROWS - 1) - HW},${cy(0, ROWS - 1)}`;
  const T = 26;
  const down = (p: string) => {
    const [x, y] = p.split(",").map(Number);
    return `${x},${y + T}`;
  };

  const teamStories = stories.filter((s) => s.rosterId === selected?.rosterId).slice(0, 3);
  const [selColor] = selected ? colorOf(selected) : ["#fff"];
  const approvalColor = (a: number) => (a < 25 ? "#ef4444" : a < 50 ? "#f59e0b" : "#22c55e");

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div ref={scroller} className="relative overflow-x-auto rounded-2xl border border-white/10 bg-[#0e1424]">
        <div className="sticky left-0 px-4 pt-3 text-xs text-zinc-500 lg:hidden">Drag sideways to look around town</div>
        <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="block min-w-[860px] w-full" role="img" aria-label="Isometric map of the league town with one stadium per team">
          {[[90, 60], [240, 110], [1010, 70], [1100, 420], [60, 470], [930, 650], [200, 640], [760, 40]].map(([x, y], i) => (
            <circle key={i} className="blink" style={{ animationDelay: `${i * 0.4}s` }} cx={x} cy={y} r={1.6} fill="#fff" opacity={0.6} />
          ))}
          <polygon points={`${left} ${bottom} ${down(bottom)} ${down(left)}`} fill="#3f2d1e" />
          <polygon points={`${bottom} ${right} ${down(right)} ${down(bottom)}`} fill="#5b4330" />
          <polygon points={`${top} ${right} ${bottom} ${left}`} fill="#475569" />

          {tiles.map((t) => {
            const x = cx(t.cell.c, t.cell.r);
            const y = cy(t.cell.c, t.cell.r);
            if (t.kind !== "team")
              return (
                <g key={t.kind} transform={`translate(${x} ${y})`}>
                  {t.kind === "office" ? <Office /> : t.kind === "pond" ? <Pond /> : <Park />}
                </g>
              );
            const [color, dark] = colorOf(t.team);
            return (
              <g
                key={t.team.rosterId}
                transform={`translate(${x} ${y})`}
                className="cursor-pointer outline-none"
                role="button"
                tabIndex={0}
                aria-label={`${t.team.name}, ${t.team.wins}-${t.team.losses}. ${t.team.status}`}
                onClick={() => select(t.team.rosterId)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    select(t.team.rosterId);
                  }
                }}
              >
                <Stadium team={t.team} color={color} dark={dark} selected={t.team.rosterId === selected?.rosterId} />
              </g>
            );
          })}
        </svg>
      </div>

      {selected && (
        <aside ref={panel} className="rounded-2xl border border-white/10 bg-[#0e1424] p-5">
          <div className="text-xs uppercase tracking-widest text-zinc-500">Front office</div>
          <h2 className="font-display mt-1 text-4xl leading-none" style={{ color: selColor }}>
            {selected.name}
          </h2>
          <div className="mt-1 text-sm text-zinc-400">
            GM @{selected.manager} · {selected.wins}-{selected.losses} · {selected.points.toFixed(1)} pts
          </div>

          <div className="mt-5 flex items-baseline justify-between">
            <span className="text-sm text-zinc-400">Owner approval</span>
            <span className="font-display text-3xl" style={{ color: approvalColor(selected.approval) }}>
              {selected.approval}%
            </span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-white/10">
            <div className="h-2 rounded-full" style={{ width: `${selected.approval}%`, background: approvalColor(selected.approval) }} />
          </div>
          <div className="mt-3 rounded-lg bg-white/5 px-3 py-2 text-sm font-medium text-zinc-100">
            {selected.status}
          </div>
          <div className="mt-2 text-xs text-zinc-500">
            {selected.streak === 0
              ? "No streak"
              : `${Math.abs(selected.streak)} straight ${selected.streak > 0 ? "wins" : "losses"}`}
            {" · "}
            {selected.moves} roster {selected.moves === 1 ? "move" : "moves"} in the last 7 days
          </div>

          <div className="mt-6 text-xs uppercase tracking-widest text-zinc-500">From the beat</div>
          {teamStories.length ? (
            <ul className="mt-2 space-y-3">
              {teamStories.map((s) => (
                <li key={s.id} className="border-l-2 border-red-500 pl-3">
                  <div className="font-mono text-[11px] text-zinc-500">{s.when}</div>
                  <div className="text-sm font-semibold leading-snug text-zinc-100">{s.headline}</div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-zinc-400">
              No moves this week. The beat reporter has asked to be reassigned.
            </p>
          )}
        </aside>
      )}
    </div>
  );
}
