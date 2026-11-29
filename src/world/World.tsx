"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { CHAR_HEIGHT, Character, cast } from "./Character";
import { speak, stopSpeaking } from "./voice";
import type { Door, NpcSpec, OverlayProps, RoomDef, RoomId, WorldData } from "./types";

const LOADERS: Record<RoomId, () => Promise<{ default: RoomDef }>> = {
  hub: () => import("./rooms/hub"),
  studio: () => import("./rooms/studio"),
  stadium: () => import("./rooms/stadium"),
  locker: () => import("./rooms/locker"),
  office: () => import("./rooms/office"),
  bar: () => import("./rooms/bar"),
  press: () => import("./rooms/press"),
  owner: () => import("./rooms/owner"),
  practice: () => import("./rooms/practice"),
};
const ROOM_IDS = Object.keys(LOADERS) as RoomId[];

const OVERLAYS: Record<NonNullable<NpcSpec["action"]>, () => Promise<{ default: ComponentType<OverlayProps> }>> = {
  showdown: () => import("./games/Showdown"),
  press: () => import("./games/PressConference"),
};

const VH = 540;
const SPEED = 320;
const PLAYER_LOOK = cast("intern");
const PLAYER_SCALE = 0.88;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type Runtime = { x: number; dir: 1 | -1; wait: number; goal: number };
type Bubble = { text: string; until: number };

export default function World({ data }: { data: WorldData }) {
  const hottest = useMemo(() => [...data.teams].sort((a, b) => a.approval - b.approval)[0], [data.teams]);
  const [teamId, setTeamId] = useState(hottest.rosterId);
  const team = data.teams.find((t) => t.rosterId === teamId) ?? hottest;
  const ctx = useMemo(() => ({ data, team }), [data, team]);

  const [roomId, setRoomId] = useState<RoomId>(() => {
    if (typeof window === "undefined") return "hub";
    const h = window.location.hash.replace("#room=", "") as RoomId;
    return ROOM_IDS.includes(h) ? h : "hub";
  });
  const [room, setRoom] = useState<RoomDef | null>(null);
  const [fade, setFade] = useState(true);
  const [near, setNear] = useState<Door | null>(null);
  const [bubbles, setBubbles] = useState<Record<string, Bubble>>({});
  const [mapOpen, setMapOpen] = useState(false);
  const [allRooms, setAllRooms] = useState<RoomDef[] | null>(null);
  const [Overlay, setOverlay] = useState<ComponentType<OverlayProps> | null>(null);
  const [sound, setSound] = useState(false);
  const soundRef = useRef(false);

  const [vw, setVw] = useState(960);
  const vwRef = useRef(960);
  const frame = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const camG = useRef<SVGGElement>(null);
  const playerG = useRef<SVGGElement>(null);
  const playerFlip = useRef<SVGGElement>(null);
  const playerTag = useRef<SVGGElement>(null);
  const npcEls = useRef(new Map<string, { g: SVGGElement | null; flip: SVGGElement | null; top: SVGGElement | null }>());
  const runtime = useRef(new Map<string, Runtime>());
  const px = useRef(480);
  const cam = useRef(0);
  const facing = useRef<1 | -1>(1);
  const target = useRef<number | null>(null);
  const pending = useRef<(() => void) | null>(null);
  const keys = useRef({ left: false, right: false });
  const prevRoom = useRef<RoomId | null>(null);
  const nearRef = useRef<RoomId | null>(null);
  const bubblesRef = useRef(bubbles);
  const lineIdx = useRef(new Map<string, number>());
  const paused = mapOpen || Overlay !== null;
  const pausedRef = useRef(paused);

  useEffect(() => {
    bubblesRef.current = bubbles;
    pausedRef.current = paused;
    soundRef.current = sound;
    vwRef.current = vw;
  }, [bubbles, paused, sound, vw]);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.height > 0) setVw(Math.round(Math.min(1260, Math.max(300, (VH * r.width) / r.height))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const npcs = useMemo(() => (room ? room.npcs(ctx) : []), [room, ctx]);
  const script = useMemo(() => room?.script?.(ctx) ?? [], [room, ctx]);
  const holdUntil = useRef(0);

  useEffect(() => {
    const m = /overlay=(showdown|press)/.exec(window.location.hash);
    if (m) OVERLAYS[m[1] as keyof typeof OVERLAYS]().then((mod) => setOverlay(() => mod.default));
  }, []);

  useEffect(() => {
    let alive = true;
    LOADERS[roomId]().then((m) => {
      if (!alive) return;
      const def = m.default;
      const back = def.doors.find((d) => d.to === prevRoom.current);
      px.current = back ? back.x : def.spawnX;
      cam.current = clamp(px.current - vwRef.current / 2, 0, Math.max(0, def.width - vwRef.current));
      target.current = null;
      pending.current = null;
      runtime.current.clear();
      lineIdx.current.clear();
      setBubbles({});
      setRoom(def);
      setFade(false);
      if (!window.location.hash.includes("overlay=")) window.history.replaceState(null, "", `#room=${roomId}`);
    });
    return () => {
      alive = false;
    };
  }, [roomId]);

  const go = useCallback((to: RoomId) => {
    setMapOpen(false);
    stopSpeaking();
    setFade(true);
    setTimeout(() => {
      setRoomId((cur) => {
        if (cur === to) setFade(false);
        else prevRoom.current = cur;
        return to;
      });
    }, 200);
  }, []);

  useEffect(() => {
    const onHash = () => {
      const h = window.location.hash.replace("#room=", "") as RoomId;
      if (ROOM_IDS.includes(h)) go(h);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [go]);

  const say = useCallback((id: string, text: string, ms: number) => {
    setBubbles((b) => ({ ...b, [id]: { text, until: Date.now() + ms } }));
  }, []);

  const talkTo = useCallback(
    (npc: NpcSpec) => {
      const rt = runtime.current.get(npc.id);
      const nx = rt?.x ?? npc.x;
      const side = px.current < nx ? -1 : 1;
      target.current = nx + side * 95;
      pending.current = () => {
        facing.current = side === -1 ? 1 : -1;
        if (npc.action) {
          OVERLAYS[npc.action]().then((m) => setOverlay(() => m.default));
          return;
        }
        if (!npc.lines.length) return;
        const i = lineIdx.current.get(npc.id) ?? 0;
        lineIdx.current.set(npc.id, i + 1);
        const text = npc.lines[i % npc.lines.length];
        say(npc.id, text, soundRef.current ? 12000 : 6500);
        holdUntil.current = Date.now() + (soundRef.current ? 12000 : 6500);
        if (soundRef.current) {
          speak(text, npc.voice ?? "gm").then(() => {
            holdUntil.current = Date.now() + 600;
            setBubbles((b) => (b[npc.id]?.text === text ? { ...b, [npc.id]: { text, until: Date.now() + 900 } } : b));
          });
        }
      };
    },
    [say],
  );

  useEffect(() => {
    if (!room) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!pausedRef.current) {
        const dir = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0);
        if (dir) {
          target.current = null;
          pending.current = null;
          px.current += dir * SPEED * dt;
          facing.current = dir as 1 | -1;
        } else if (target.current !== null) {
          const d = target.current - px.current;
          if (Math.abs(d) < 5) {
            target.current = null;
            const act = pending.current;
            pending.current = null;
            act?.();
          } else {
            px.current += Math.sign(d) * Math.min(Math.abs(d), SPEED * dt);
            facing.current = d > 0 ? 1 : -1;
          }
        }
        px.current = clamp(px.current, 40, room.width - 40);
        const walking = dir !== 0 || target.current !== null;
        playerG.current?.setAttribute("transform", `translate(${px.current} ${room.floorY})`);
        playerG.current?.setAttribute("data-walk", walking ? "1" : "0");
        const ps = PLAYER_SCALE * (room.charScale ?? 1);
        playerFlip.current?.setAttribute("transform", `scale(${facing.current * ps} ${ps})`);
        playerTag.current?.setAttribute("transform", `translate(${px.current} ${room.floorY})`);

        const goal = clamp(px.current - vwRef.current / 2, 0, Math.max(0, room.width - vwRef.current));
        cam.current += (goal - cam.current) * Math.min(1, dt * 7);
        camG.current?.setAttribute("transform", `translate(${-cam.current} 0)`);

        for (const n of npcs) {
          let rt = runtime.current.get(n.id);
          if (!rt) {
            rt = { x: n.x, dir: n.facing ?? 1, wait: Math.random() * 2, goal: n.x };
            runtime.current.set(n.id, rt);
          }
          const talking = (bubblesRef.current[n.id]?.until ?? 0) > Date.now();
          const range = n.range ?? 140;
          const speed = n.speed ?? 70;
          let moving = false;
          if (talking) {
            if (Math.abs(px.current - rt.x) < 260) rt.dir = px.current > rt.x ? 1 : -1;
          } else if (n.behavior === "pace") {
            rt.x += rt.dir * speed * dt;
            if (rt.x > n.x + range) rt.dir = -1;
            if (rt.x < n.x - range) rt.dir = 1;
            moving = true;
          } else if (n.behavior === "wander") {
            if (rt.wait > 0) rt.wait -= dt;
            else {
              const d = rt.goal - rt.x;
              if (Math.abs(d) < 3) {
                rt.wait = 1 + Math.random() * 3.5;
                rt.goal = n.x + (Math.random() * 2 - 1) * range;
              } else {
                rt.x += Math.sign(d) * Math.min(Math.abs(d), speed * dt);
                rt.dir = d > 0 ? 1 : -1;
                moving = true;
              }
            }
          }
          const el = npcEls.current.get(n.id);
          const s = (n.scale ?? 1) * (room.charScale ?? 1);
          el?.g?.setAttribute("transform", `translate(${rt.x} ${room.floorY})`);
          el?.g?.setAttribute("data-walk", moving ? "1" : "0");
          el?.g?.setAttribute("data-talk", talking ? "1" : "0");
          el?.flip?.setAttribute("transform", `scale(${rt.dir * s} ${s})`);
          el?.top?.setAttribute("transform", `translate(${rt.x} ${room.floorY - (CHAR_HEIGHT + 34) * s})`);
        }

        const d = room.doors.find((door) => Math.abs(door.x - px.current) < 75) ?? null;
        if ((d?.to ?? null) !== nearRef.current) {
          nearRef.current = d?.to ?? null;
          setNear(d);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [room, npcs]);

  useEffect(() => {
    if (!room) return;
    let n = 0;
    const scripted = new Set(script.map((l) => l.who));
    const timer = setInterval(() => {
      const now = Date.now();
      n++;
      setBubbles((b) => {
        const kept = Object.fromEntries(Object.entries(b).filter(([, v]) => v.until > now));
        const changed = Object.keys(kept).length !== Object.keys(b).length;
        if (n % 4 || pausedRef.current) return changed ? kept : b;
        const busy = npcs.filter((npc) => kept[npc.id]).map((npc) => runtime.current.get(npc.id)?.x ?? npc.x);
        const visible = npcs.filter((npc) => {
          const x = runtime.current.get(npc.id)?.x ?? npc.x;
          if (busy.some((bx) => Math.abs(bx - x) < 330)) return false;
          return npc.lines.length && !npc.action && !kept[npc.id] && !scripted.has(npc.id) && x > cam.current - 60 && x < cam.current + vwRef.current + 60;
        });
        if (!visible.length || Object.keys(kept).length >= 2) return changed ? kept : b;
        const pick = visible[Math.floor(Math.random() * visible.length)];
        const i = lineIdx.current.get(pick.id) ?? Math.floor(Math.random() * pick.lines.length);
        lineIdx.current.set(pick.id, i + 1);
        return { ...kept, [pick.id]: { text: pick.lines[i % pick.lines.length], until: now + 4800 } };
      });
    }, 800);
    return () => clearInterval(timer);
  }, [room, npcs, script]);

  useEffect(() => {
    const speakers = script.filter((l) => npcs.some((n) => n.id === l.who));
    if (!speakers.length) return;
    let cancelled = false;
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      if (cancelled) return;
      if (pausedRef.current || Date.now() < holdUntil.current) {
        timer = setTimeout(next, 500);
        return;
      }
      const line = speakers[i % speakers.length];
      i++;
      const npc = npcs.find((n) => n.id === line.who)!;
      if (soundRef.current) {
        say(npc.id, line.text, 15000);
        speak(line.text, npc.voice ?? "gm").then(() => {
          if (cancelled) return;
          setBubbles((b) => (b[npc.id]?.text === line.text ? { ...b, [npc.id]: { text: line.text, until: Date.now() + 250 } } : b));
          timer = setTimeout(next, 450);
        });
      } else {
        const ms = 1700 + line.text.length * 55;
        say(npc.id, line.text, ms);
        timer = setTimeout(next, ms + 400);
      }
    };
    timer = setTimeout(next, 1400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [script, npcs, say]);

  useEffect(() => {
    const set = (e: KeyboardEvent, down: boolean) => {
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowLeft" || e.key === "a") keys.current.left = down;
      else if (e.key === "ArrowRight" || e.key === "d") keys.current.right = down;
      else if (down && (e.key === "ArrowUp" || e.key === "w" || e.key === "Enter")) {
        if (nearRef.current && !pausedRef.current) go(nearRef.current);
      } else if (down && e.key === " ") {
        const closest = npcs
          .map((n) => ({ n, d: Math.abs((runtime.current.get(n.id)?.x ?? n.x) - px.current) }))
          .sort((a, b) => a.d - b.d)[0];
        if (closest && closest.d < 200 && !pausedRef.current) talkTo(closest.n);
      } else if (down && e.key === "m") setMapOpen((v) => !v);
      else if (down && e.key === "Escape") setMapOpen(false);
      else return;
      e.preventDefault();
    };
    const down = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [go, npcs, talkTo]);

  useEffect(() => {
    if (!mapOpen || allRooms) return;
    Promise.all(ROOM_IDS.map((id) => LOADERS[id]().then((m) => m.default))).then(setAllRooms);
  }, [mapOpen, allRooms]);

  const walkTo = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r || !room) return;
    target.current = clamp(((e.clientX - r.left) / r.width) * vwRef.current + cam.current, 40, room.width - 40);
    pending.current = null;
  };

  const latest = data.stories[0];
  const btn = "pointer-events-auto rounded-lg border border-white/20 bg-black/70 px-3 py-1.5 text-sm font-semibold backdrop-blur hover:bg-black/90";

  return (
    <div>
      <div
        ref={frame}
        className="relative h-[72svh] max-h-[640px] w-full touch-none select-none overflow-hidden rounded-2xl border border-white/10 bg-black sm:aspect-video sm:h-auto sm:max-h-none"
      >
        <svg ref={svg} viewBox={`0 0 ${vw} ${VH}`} className="block h-full w-full cursor-pointer" onPointerDown={walkTo}>
          {room && (
            <g ref={camG}>
              <room.Background {...ctx} />
              {room.doors.map((d) => (
                <g
                  key={d.to}
                  transform={`translate(${d.x} ${room.floorY - 262})`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    target.current = d.x;
                    pending.current = () => go(d.to);
                  }}
                >
                  <rect x={-78} y={-15} width={156} height={30} rx={15} fill={near?.to === d.to ? "#dc2626" : "#0b0f1a"} stroke="#fff" strokeOpacity={0.5} strokeWidth={1.5} />
                  <text x={0} y={5.5} textAnchor="middle" fontSize={14} fontWeight={700} fill="#fff">▲ {d.label}</text>
                </g>
              ))}
              {npcs.map((n) => (
                <g
                  key={n.id}
                  ref={(g) => {
                    npcEls.current.set(n.id, { ...(npcEls.current.get(n.id) ?? { flip: null, top: null }), g });
                  }}
                  transform={`translate(${n.x} ${room.floorY})`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    talkTo(n);
                  }}
                >
                  <g
                    ref={(flip) => {
                      npcEls.current.set(n.id, { ...(npcEls.current.get(n.id) ?? { g: null, top: null }), flip });
                    }}
                    transform={`scale(${(n.facing ?? 1) * (n.scale ?? 1) * (room.charScale ?? 1)} ${(n.scale ?? 1) * (room.charScale ?? 1)})`}
                  >
                    <Character look={n.look} mood={n.mood} />
                  </g>
                </g>
              ))}
              <g ref={playerG}>
                <g ref={playerFlip}>
                  <Character look={PLAYER_LOOK} />
                </g>
              </g>
              {room.Foreground && <room.Foreground {...ctx} />}
              {npcs.map((n) => {
                const b = bubbles[n.id];
                const label = n.action ? `${n.name} · tap to play` : n.name;
                const w = label.length * 6.3 + 16;
                return (
                  <g
                    key={n.id}
                    ref={(top) => {
                      npcEls.current.set(n.id, { ...(npcEls.current.get(n.id) ?? { g: null, flip: null }), top });
                    }}
                    transform={`translate(${n.x} ${room.floorY - (CHAR_HEIGHT + 34) * (n.scale ?? 1) * (room.charScale ?? 1)})`}
                    pointerEvents="none"
                  >
                    <rect x={-w / 2} y={-12} width={w} height={17} rx={8.5} fill={n.action ? "#dc2626" : "#0b0f1a"} opacity={0.85} />
                    <text x={0} y={0.5} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff">{label}</text>
                    {b && (
                      <foreignObject x={-145} y={-196} width={290} height={180}>
                        <div className="flex h-full items-end justify-center">
                          <div className="rounded-xl border-2 border-zinc-900 bg-white px-3 py-2 text-center text-[15px] font-semibold leading-snug text-zinc-900">
                            {b.text}
                          </div>
                        </div>
                      </foreignObject>
                    )}
                  </g>
                );
              })}
              <g ref={playerTag} pointerEvents="none">
                <g transform={`translate(0 ${-(CHAR_HEIGHT * PLAYER_SCALE * (room.charScale ?? 1) + 12)})`}>
                  <rect x={-19} y={-17} width={38} height={17} rx={8.5} fill="#fde047" />
                  <text x={0} y={-4.5} textAnchor="middle" fontSize={11} fontWeight={800} fill="#0b0f1a">YOU</text>
                </g>
              </g>
            </g>
          )}
        </svg>

        <div className={`pointer-events-none absolute inset-0 bg-black transition-opacity duration-200 ${fade ? "opacity-100" : "opacity-0"}`} />

        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <div className="font-display rounded-lg bg-black/70 px-3 py-1 text-xl tracking-wider backdrop-blur sm:text-2xl">
            {room?.name ?? "Loading"}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <label className={`${btn} flex items-center gap-2`}>
              <span className="hidden text-zinc-400 sm:inline">Following</span>
              <select
                className="max-w-36 bg-transparent font-semibold outline-none"
                value={team.rosterId}
                onChange={(e) => {
                  stopSpeaking();
                  setBubbles({});
                  lineIdx.current.clear();
                  setTeamId(Number(e.target.value));
                }}
              >
                {data.teams.map((t) => (
                  <option key={t.rosterId} value={t.rosterId} className="bg-zinc-900">
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              className={btn}
              aria-pressed={sound}
              onClick={() => {
                if (sound) stopSpeaking();
                setSound(!sound);
              }}
            >
              Voices {sound ? "on" : "off"}
            </button>
            <button className={btn} onClick={() => setMapOpen(true)}>Map</button>
          </div>
        </div>

        {near && !paused && (
          <button
            className="font-display absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-red-600 px-5 py-2 text-lg tracking-wider hover:bg-red-500"
            onClick={() => go(near.to)}
          >
            Enter {near.label} ↑
          </button>
        )}

        {mapOpen && (
          <div className="absolute inset-0 overflow-y-auto bg-black/90 p-4 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-3xl tracking-wider">Where to?</h2>
              <button className={btn} onClick={() => setMapOpen(false)}>Close</button>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(allRooms ?? []).map((r) => (
                <button
                  key={r.id}
                  onClick={() => go(r.id)}
                  className={`min-w-0 rounded-xl border p-3 text-left ${r.id === roomId ? "border-red-500 bg-red-950/50" : "border-white/15 bg-white/5 hover:bg-white/10"}`}
                >
                  <div className="font-display text-xl tracking-wider">{r.name}</div>
                  <div className="text-xs leading-snug text-zinc-400">{r.blurb(ctx)}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {Overlay && (
          <div className="absolute inset-0 overflow-y-auto bg-black/95">
            <Overlay {...ctx} onClose={() => setOverlay(null)} />
          </div>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
        <span>Tap anywhere to walk · tap a person to talk · arrow keys, space and M also work</span>
        {latest && (
          <button
            className="rounded-full border border-red-500/50 bg-red-950/40 px-3 py-1 font-semibold text-red-200 hover:bg-red-900/50"
            onClick={() => {
              setTeamId(latest.rosterId);
              go("locker");
            }}
          >
            Breaking: {latest.headline.slice(0, 60)}… Go there →
          </button>
        )}
      </div>
    </div>
  );
}
