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
  alley: () => import("./rooms/alley"),
  tailgate: () => import("./rooms/tailgate"),
};
const ROOM_IDS = Object.keys(LOADERS) as RoomId[];

type OverlayKind = NonNullable<NpcSpec["action"]> | "roster";
const OVERLAYS: Record<OverlayKind, () => Promise<{ default: ComponentType<OverlayProps> }>> = {
  showdown: () => import("./games/Showdown"),
  press: () => import("./games/PressConference"),
  roster: () => import("./games/Roster"),
};

const VH = 540;
const SPEED = 320;
const PLAYER_LOOK = cast("intern");
const PLAYER_SCALE = 0.88;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type Mode = "watch" | "explore";
type Runtime = {
  x: number;
  dir: 1 | -1;
  wait: number;
  goal: number;
  hidden: boolean;
  /** Scripted destination; overrides wandering until reached. */
  override: number | null;
  fast: boolean;
  emote: string;
  emoteUntil: number;
};
type Bubble = { text: string; until: number };
type Line = { who: string; name: string; text: string };

function initialView(): { room: RoomId; mode: Mode; started: boolean } {
  const h = window.location.hash;
  const w = /watch=(\w+)/.exec(h)?.[1] as RoomId | undefined;
  if (w && ROOM_IDS.includes(w)) return { room: w, mode: "watch", started: true };
  const r = /room=(\w+)/.exec(h)?.[1] as RoomId | undefined;
  if (r && ROOM_IDS.includes(r)) return { room: r, mode: "explore", started: true };
  if (h.includes("overlay=")) return { room: "hub", mode: "explore", started: true };
  return { room: "hub", mode: "explore", started: false };
}

export default function World({ data }: { data: WorldData }) {
  const [init] = useState(initialView);
  const [roomId, setRoomId] = useState<RoomId>(init.room);
  // Coverage: every room works its way through the league, most newsworthy team first, and each room
  // starts somewhere different so the town is never all about one team. `pinned` is a testing override.
  const order = useMemo(() => {
    const newest = data.stories[0]?.rosterId;
    const heat = (t: (typeof data.teams)[number]) =>
      Math.abs(t.streak) * 2 + t.moves * 1.5 + Math.abs(t.approval - 50) / 10 + (t.rosterId === newest ? 6 : 0);
    return [...data.teams].sort((a, b) => heat(b) - heat(a));
  }, [data]);
  const [turn, setTurn] = useState(() => Math.floor(Date.now() / 60000));
  const [pinned, setPinned] = useState<number | null>(() => {
    const t = Number(/team=(\d+)/.exec(window.location.hash)?.[1]);
    return t ? t : null;
  });
  const [devPicker] = useState(() => /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname));
  const offset = ROOM_IDS.indexOf(roomId) * 5;
  const team = data.teams.find((t) => t.rosterId === pinned) ?? order[(turn + offset) % order.length];
  const ctx = useMemo(() => ({ data, team }), [data, team]);

  const [mode, setMode] = useState<Mode>(init.mode);
  const [started, setStarted] = useState(init.started);
  const [room, setRoom] = useState<RoomDef | null>(null);
  const [fade, setFade] = useState(true);
  const [near, setNear] = useState<Door | null>(null);
  const [bubbles, setBubbles] = useState<Record<string, Bubble>>({});
  const [line, setLine] = useState<Line | null>(null);
  const [fx, setFx] = useState<{ kind: "quake" | "flash"; n: number } | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [allRooms, setAllRooms] = useState<RoomDef[] | null>(null);
  const [Overlay, setOverlay] = useState<ComponentType<OverlayProps> | null>(null);
  const [sound, setSound] = useState(false);
  const [realVoices, setRealVoices] = useState(false);
  const [vw, setVw] = useState(960);

  const frame = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const camG = useRef<SVGGElement>(null);
  const playerG = useRef<SVGGElement>(null);
  const playerFlip = useRef<SVGGElement>(null);
  const playerTag = useRef<SVGGElement>(null);
  type Els = { g: SVGGElement | null; flip: SVGGElement | null; top: SVGGElement | null; tag: SVGGElement | null };
  const npcEls = useRef(new Map<string, Els>());
  const runtime = useRef(new Map<string, Runtime>());
  const px = useRef(480);
  const cam = useRef(0);
  const zoom = useRef(1);
  const liftCur = useRef(0);
  const facing = useRef<1 | -1>(1);
  const target = useRef<number | null>(null);
  const pending = useRef<(() => void) | null>(null);
  const keys = useRef({ left: false, right: false });
  const prevRoom = useRef<RoomId | null>(null);
  const nearRef = useRef<RoomId | null>(null);
  const lineIdx = useRef(new Map<string, number>());
  const holdUntil = useRef(0);
  const lastSpeaker = useRef<string | null>(null);
  const brawlG = useRef<SVGGElement>(null);
  const brawlAt = useRef<number | null>(null);
  const frozen = mapOpen || Overlay !== null;
  const paused = frozen || !started;

  // Mirrors of state for the animation loop and the scene runner, which must not restart when these change.
  const live = useRef({ bubbles, paused, frozen, sound, vw, mode, line, roomId, ctx, pinned });
  useEffect(() => {
    live.current = { bubbles, paused, frozen, sound, vw, mode, line, roomId, ctx, pinned };
  });

  const setEl = (id: string, part: Partial<Els>) => {
    npcEls.current.set(id, { ...(npcEls.current.get(id) ?? { g: null, flip: null, top: null, tag: null }), ...part });
  };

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

  useEffect(() => {
    fetch("/api/voice")
      .then((r) => (r.ok ? r.json() : { real: false }))
      .then((j: { real?: boolean }) => {
        if (j.real) {
          setRealVoices(true);
          setSound(true);
        }
      })
      .catch(() => {});
    const m = /overlay=(showdown|press|roster)/.exec(window.location.hash);
    if (m) OVERLAYS[m[1] as OverlayKind]().then((mod) => setOverlay(() => mod.default));
  }, []);

  const npcs = useMemo(() => (room ? room.npcs(ctx) : []), [room, ctx]);
  const script = useMemo(() => room?.script?.(ctx) ?? [], [room, ctx]);

  const rtFor = useCallback((n: NpcSpec) => {
    let rt = runtime.current.get(n.id);
    if (!rt) {
      rt = { x: n.x, dir: n.facing ?? 1, wait: 1 + (n.x % 7) * 0.4, goal: n.x, hidden: !!n.offstage, override: null, fast: false, emote: "", emoteUntil: 0 };
      runtime.current.set(n.id, rt);
    }
    return rt;
  }, []);

  useEffect(() => {
    let alive = true;
    LOADERS[roomId]().then((m) => {
      if (!alive) return;
      const def = m.default;
      const { vw: w, mode: md } = live.current;
      const back = def.doors.find((d) => d.to === prevRoom.current);
      px.current = back ? back.x : def.spawnX;
      cam.current = clamp(px.current - w / 2, 0, Math.max(0, def.width - w));
      target.current = null;
      pending.current = null;
      lastSpeaker.current = null;
      runtime.current.clear();
      lineIdx.current.clear();
      setBubbles({});
      setLine(null);
      setRoom(def);
      setFade(false);
      if (!window.location.hash.includes("overlay=")) {
        window.history.replaceState(null, "", md === "explore" ? `#room=${roomId}` : `#watch=${roomId}`);
      }
    });
    return () => {
      alive = false;
    };
  }, [roomId]);

  const go = useCallback((to: RoomId) => {
    setMapOpen(false);
    stopSpeaking();
    setLine(null);
    setFade(true);
    setTimeout(() => {
      setRoomId((cur) => {
        if (cur === to) setFade(false);
        else prevRoom.current = cur;
        return to;
      });
    }, 220);
  }, []);

  /** Tune out: back to walking around. The scene keeps playing. */
  const explore = useCallback(() => {
    setStarted(true);
    setMode("explore");
    px.current = clamp(cam.current + live.current.vw / zoom.current / 2, 40, 1e6);
    window.history.replaceState(null, "", `#room=${live.current.roomId}`);
  }, []);

  /** Tune in: the camera follows whoever is talking and everything else dims. */
  const tuneIn = useCallback(() => {
    setStarted(true);
    setMode("watch");
    setBubbles({});
    target.current = null;
    window.history.replaceState(null, "", `#watch=${live.current.roomId}`);
  }, []);

  useEffect(() => {
    const onHash = () => {
      const h = window.location.hash;
      const w = /watch=(\w+)/.exec(h)?.[1] as RoomId | undefined;
      const r = /room=(\w+)/.exec(h)?.[1] as RoomId | undefined;
      const id = w ?? r;
      if (!id || !ROOM_IDS.includes(id)) return;
      setStarted(true);
      setMode(w ? "watch" : "explore");
      go(id);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [go]);

  const say = useCallback((id: string, text: string, ms: number) => {
    setBubbles((b) => ({ ...b, [id]: { text, until: Date.now() + ms } }));
  }, []);

  const openOverlay = useCallback((kind: OverlayKind) => {
    stopSpeaking();
    setMapOpen(false);
    OVERLAYS[kind]().then((m) => setOverlay(() => m.default));
  }, []);

  const talkTo = useCallback(
    (npc: NpcSpec) => {
      const nx = runtime.current.get(npc.id)?.x ?? npc.x;
      const side = px.current < nx ? -1 : 1;
      target.current = nx + side * 95;
      pending.current = () => {
        facing.current = side === -1 ? 1 : -1;
        if (npc.action) return openOverlay(npc.action);
        if (!npc.lines.length) return;
        const i = lineIdx.current.get(npc.id) ?? 0;
        lineIdx.current.set(npc.id, i + 1);
        const text = npc.lines[i % npc.lines.length];
        const voiced = live.current.sound;
        say(npc.id, text, voiced ? 12000 : 6500);
        holdUntil.current = Date.now() + (voiced ? 12000 : 6500);
        if (voiced) {
          speak(text, npc.voice ?? "gm").then(() => {
            holdUntil.current = Date.now() + 600;
            setBubbles((b) => (b[npc.id]?.text === text ? { ...b, [npc.id]: { text, until: Date.now() + 900 } } : b));
          });
        }
      };
    },
    [say, openOverlay],
  );

  // Animation loop: visitor, camera, every character. Mutates the DOM directly; no React renders per frame.
  useEffect(() => {
    if (!room) return;
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      const L = live.current;
      const watching = L.mode === "watch";
      const cs = room.charScale ?? 1;
      if (!L.frozen) {
        if (!watching) {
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
          const ps = PLAYER_SCALE * cs;
          playerFlip.current?.setAttribute("transform", `scale(${facing.current * ps} ${ps})`);
          playerTag.current?.setAttribute("transform", `translate(${px.current} ${room.floorY})`);
        }

        const speakerId = L.line?.who ?? null;
        for (const n of npcs) {
          const rt = rtFor(n);
          const tapped = (L.bubbles[n.id]?.until ?? 0) > Date.now();
          const talking = tapped || speakerId === n.id;
          const range = n.range ?? 140;
          const speed = n.speed ?? 70;
          let moving = false;
          if (rt.override !== null) {
            const d = rt.override - rt.x;
            if (Math.abs(d) < 4) rt.override = null;
            else {
              rt.x += Math.sign(d) * Math.min(Math.abs(d), (rt.fast ? 430 : 190) * dt);
              rt.dir = d > 0 ? 1 : -1;
              moving = true;
            }
          } else if (rt.emote === "fall") {
            // stays down until a getup beat
          } else if (talking) {
            if (tapped && Math.abs(px.current - rt.x) < 260) rt.dir = px.current > rt.x ? 1 : -1;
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
                rt.wait = 1.5 + Math.random() * 4;
                rt.goal = n.x + (Math.random() * 2 - 1) * range;
              } else {
                rt.x += Math.sign(d) * Math.min(Math.abs(d), speed * dt);
                rt.dir = d > 0 ? 1 : -1;
                moving = true;
              }
            }
          }
          if (rt.emote && rt.emote !== "fall" && Date.now() > rt.emoteUntil) rt.emote = "";
          const el = npcEls.current.get(n.id);
          const s = (n.scale ?? 1) * cs;
          el?.g?.setAttribute("transform", `translate(${rt.x} ${room.floorY})`);
          el?.g?.setAttribute("display", rt.hidden ? "none" : "inline");
          el?.g?.setAttribute("data-walk", moving ? "1" : "0");
          el?.g?.setAttribute("data-talk", talking ? "1" : "0");
          el?.g?.setAttribute("data-emote", rt.emote);
          el?.flip?.setAttribute("transform", `scale(${rt.dir * s} ${s})`);
          el?.top?.setAttribute("transform", `translate(${rt.x} ${room.floorY - (CHAR_HEIGHT + 34) * s})`);
          const showTag = !rt.hidden && !watching && (!!n.action || Math.abs(px.current - rt.x) < 200);
          el?.tag?.setAttribute("display", showTag ? "inline" : "none");
        }

        brawlG.current?.setAttribute("display", brawlAt.current === null ? "none" : "inline");
        if (brawlAt.current !== null) brawlG.current?.setAttribute("transform", `translate(${brawlAt.current} ${room.floorY}) scale(${cs})`);

        // Camera: follow the visitor when exploring; when watching, glide to whoever is speaking and push in.
        let focus = px.current;
        let z = 1;
        if (watching) {
          const id = speakerId ?? lastSpeaker.current;
          const rt = id ? runtime.current.get(id) : undefined;
          focus = brawlAt.current ?? (rt ? rt.x : room.spawnX);
          z = L.vw >= 560 ? 1.12 : 1.04;
        }
        zoom.current += (z - zoom.current) * Math.min(1, dt * 3);
        const visible = L.vw / zoom.current;
        const goal = clamp(focus - visible / 2, 0, Math.max(0, room.width - visible));
        cam.current += (goal - cam.current) * Math.min(1, dt * (watching ? 2.6 : 7));
        // When tuned in, lift the scene so the floor (and anyone lying on it) clears the subtitle bar.
        const lift = watching ? (L.vw >= 560 ? 45 : 95) : 0;
        liftCur.current += (lift - liftCur.current) * Math.min(1, dt * 3);
        const ty = (room.floorY + 40) * (1 - zoom.current) - liftCur.current;
        camG.current?.setAttribute("transform", `translate(${-cam.current * zoom.current} ${ty}) scale(${zoom.current})`);

        const d = watching ? null : (room.doors.find((door) => Math.abs(door.x - px.current) < 75) ?? null);
        if ((d?.to ?? null) !== nearRef.current) {
          nearRef.current = d?.to ?? null;
          setNear(d);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [room, npcs, rtFor]);

  // A different followed team means different people: forget where the old ones were standing.
  useEffect(() => {
    runtime.current.clear();
    brawlAt.current = null;
    lastSpeaker.current = null;
  }, [npcs]);

  // The director: plays the room's scene one beat at a time.
  useEffect(() => {
    if (!room || !started) return;
    const beats = script.filter((b) => npcs.some((n) => n.id === b.who));
    if (!beats.length) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const wait = (ms: number) => new Promise<void>((r) => (timer = setTimeout(r, ms)));
    const arrive = async (rt: Runtime) => {
      for (let t = 0; t < 60 && rt.override !== null && !cancelled; t++) await wait(100);
      rt.override = null;
    };
    const edge = (x: number) => (x < room.width / 2 ? -90 : room.width + 90);
    const run = async () => {
      await wait(1200);
      let i = 0;
      while (!cancelled) {
        const L = live.current;
        if (L.paused || Date.now() < holdUntil.current) {
          await wait(300);
          continue;
        }
        const beat = beats[i];
        const npc = npcs.find((n) => n.id === beat.who)!;
        const rt = rtFor(npc);
        const prev = lastSpeaker.current ? runtime.current.get(lastSpeaker.current) : undefined;
        if (beat.fx) setFx((f) => ({ kind: beat.fx!, n: (f?.n ?? 0) + 1 }));
        if (beat.do === "enter") {
          const dest = beat.to ?? npc.x;
          rt.x = edge(dest);
          rt.hidden = false;
          rt.fast = true;
          rt.override = dest;
          lastSpeaker.current = npc.id;
          await arrive(rt);
        } else if (beat.do === "walk" || beat.do === "run") {
          rt.fast = beat.do === "run";
          rt.override = beat.to ?? npc.x;
          lastSpeaker.current = npc.id;
          await arrive(rt);
        } else if (beat.do === "fight") {
          const foe = npcs.find((n) => n.id === beat.with);
          if (foe && foe.id !== npc.id) {
            const frt = rtFor(foe);
            const side = rt.x < frt.x ? -1 : 1;
            rt.fast = true;
            rt.override = frt.x + side * 70;
            lastSpeaker.current = npc.id;
            await arrive(rt);
            if (cancelled) return;
            const mid = (rt.x + frt.x) / 2;
            rt.hidden = true;
            frt.hidden = true;
            brawlAt.current = mid;
            setFx((f) => ({ kind: "quake", n: (f?.n ?? 0) + 1 }));
            await wait(2700);
            brawlAt.current = null;
            rt.hidden = false;
            frt.hidden = false;
            rt.x = mid + side * 85;
            frt.x = mid - side * 85;
            rt.dir = side === -1 ? 1 : -1;
            frt.emote = "fall";
            rt.emote = "cheer";
            rt.emoteUntil = Date.now() + 1500;
            if (cancelled) return;
          }
        } else if (beat.do === "getup") {
          rt.emote = "";
        } else if (beat.do && beat.do !== "exit") {
          rt.emote = beat.do;
          rt.emoteUntil = Date.now() + 1600;
        }
        if (cancelled) return;
        if (prev && prev !== rt && rt.override === null) {
          rt.dir = prev.x > rt.x ? 1 : -1;
          if (prev.override === null && prev.emote !== "fall") prev.dir = rt.x > prev.x ? 1 : -1;
        }
        lastSpeaker.current = npc.id;
        if (beat.text) {
          setLine({ who: npc.id, name: npc.name, text: beat.text });
          if (live.current.sound) await speak(beat.text, npc.voice ?? "gm");
          else await wait(1500 + beat.text.length * 50);
          if (cancelled) return;
          setLine(null);
        } else if (beat.do && beat.do !== "exit") {
          await wait(900);
        }
        if (beat.do === "exit") {
          rt.fast = true;
          rt.override = edge(rt.x);
          await arrive(rt);
          rt.hidden = true;
        }
        await wait(260 + (beat.pause ?? 0));
        if (cancelled) return;
        i++;
        if (i >= beats.length) {
          i = 0;
          await wait(1800);
          if (live.current.pinned === null) {
            // Coverage moves on: cut to the next team in this room.
            setFade(true);
            await wait(260);
            if (cancelled) return;
            setTurn((t) => t + 1);
            setFade(false);
            return;
          }
          // Put everyone back on their marks for the next time round: walk-ons leave, the rest walk home.
          brawlAt.current = null;
          for (const n of npcs) {
            const r = rtFor(n);
            r.emote = "";
            r.fast = false;
            if (n.offstage) {
              if (!r.hidden) r.override = edge(r.x);
            } else {
              if (r.hidden) {
                r.x = edge(n.x);
                r.hidden = false;
              }
              r.override = n.x;
            }
          }
          for (let t = 0; t < 45 && !cancelled && npcs.some((n) => rtFor(n).override !== null); t++) await wait(100);
          for (const n of npcs) {
            const r = rtFor(n);
            r.override = null;
            r.hidden = !!n.offstage;
            r.x = n.x;
            r.dir = n.facing ?? r.dir;
          }
        }
      }
    };
    run();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      brawlAt.current = null;
      stopSpeaking();
    };
  }, [room, script, npcs, started, rtFor]);

  // Background chatter and bubble expiry. Only while exploring: during a scene it is just noise.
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
        const L = live.current;
        if (n % 5 || L.paused || L.mode === "watch" || L.line || Object.keys(kept).length) return changed ? kept : b;
        const visible = npcs.filter((npc) => {
          const rt = runtime.current.get(npc.id);
          const x = rt?.x ?? npc.x;
          return npc.lines.length && !npc.action && !rt?.hidden && !scripted.has(npc.id) && Math.abs(x - px.current) < 320;
        });
        if (!visible.length) return changed ? kept : b;
        const pick = visible[Math.floor(Math.random() * visible.length)];
        const i = lineIdx.current.get(pick.id) ?? Math.floor(Math.random() * pick.lines.length);
        lineIdx.current.set(pick.id, i + 1);
        return { ...kept, [pick.id]: { text: pick.lines[i % pick.lines.length], until: now + 4800 } };
      });
    }, 800);
    return () => clearInterval(timer);
  }, [room, npcs, script]);

  useEffect(() => {
    const set = (e: KeyboardEvent, down: boolean) => {
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const L = live.current;
      if (L.mode === "watch") {
        if (down) explore();
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "a") keys.current.left = down;
      else if (e.key === "ArrowRight" || e.key === "d") keys.current.right = down;
      else if (down && (e.key === "ArrowUp" || e.key === "w" || e.key === "Enter")) {
        if (nearRef.current && !L.paused) go(nearRef.current);
      } else if (down && e.key === " ") {
        const closest = npcs
          .map((n) => ({ n, d: Math.abs((runtime.current.get(n.id)?.x ?? n.x) - px.current) }))
          .sort((a, b) => a.d - b.d)[0];
        if (closest && closest.d < 200 && !L.paused) talkTo(closest.n);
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
  }, [go, npcs, talkTo, explore]);

  useEffect(() => {
    if (!mapOpen || allRooms) return;
    Promise.all(ROOM_IDS.map((id) => LOADERS[id]().then((m) => m.default))).then(setAllRooms);
  }, [mapOpen, allRooms]);

  const tapScene = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r || !room || !started) return;
    if (mode === "watch") {
      explore();
      return;
    }
    target.current = clamp((((e.clientX - r.left) / r.width) * vw) / zoom.current + cam.current, 40, room.width - 40);
    pending.current = null;
  };

  const watching = mode === "watch";
  const speaker = watching && line ? line.who : null;
  const ordered = speaker ? [...npcs.filter((n) => n.id !== speaker), ...npcs.filter((n) => n.id === speaker)] : npcs;
  const btn = "pointer-events-auto rounded-lg border border-white/20 bg-black/70 px-3 py-1.5 text-sm font-semibold backdrop-blur hover:bg-black/90";
  const big = "font-display rounded-full px-6 py-3 text-xl tracking-wider sm:text-2xl";

  return (
    <div>
      <div
        ref={frame}
        className="relative h-[72svh] max-h-[640px] w-full touch-none select-none overflow-hidden rounded-2xl border border-white/10 bg-black sm:aspect-video sm:h-auto sm:max-h-none"
      >
        <svg ref={svg} viewBox={`0 0 ${vw} ${VH}`} className="block h-full w-full cursor-pointer" onPointerDown={tapScene}>
          {room && (
            <g key={fx?.n ?? 0} className={fx?.kind === "quake" ? "fx-quake" : undefined}>
              <g ref={camG}>
                <room.Background {...ctx} />
                {!watching &&
                  room.doors.map((d) => (
                    <g
                      key={`door-${d.to}`}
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
                {[
                  ...ordered.slice(0, speaker ? -1 : undefined).map((n) => ({ kind: "npc" as const, n })),
                  { kind: "player" as const },
                  { kind: "fg" as const },
                  { kind: "dim" as const },
                  { kind: "brawl" as const },
                  ...(speaker ? ordered.slice(-1).map((n) => ({ kind: "npc" as const, n })) : []),
                ].map((item) => {
                  if (item.kind === "player")
                    return (
                      <g key="player" ref={playerG} display={watching ? "none" : "inline"}>
                        <g ref={playerFlip}>
                          <Character look={PLAYER_LOOK} />
                        </g>
                      </g>
                    );
                  if (item.kind === "fg") return room.Foreground ? <room.Foreground key="fg" {...ctx} /> : null;
                  if (item.kind === "brawl")
                    return (
                      <g key="brawl" ref={brawlG} display="none" pointerEvents="none">
                        <g className="brawl-roll">
                          {[[-62, -70, 46], [-20, -112, 52], [38, -96, 50], [70, -52, 42], [14, -44, 56], [-44, -30, 40]].map(([x, y, r], i) => (
                            <circle key={i} cx={x} cy={y} r={r} fill={i % 2 ? "#e5e7eb" : "#f8fafc"} stroke="#0f172a" strokeWidth={5} />
                          ))}
                          <circle cx={-96} cy={-104} r={15} fill="#f1c27d" stroke="#0f172a" strokeWidth={4} className="brawl-pop" />
                          <circle cx={98} cy={-88} r={15} fill="#c68642" stroke="#0f172a" strokeWidth={4} className="brawl-pop2" />
                          <rect x={52} y={-18} width={44} height={18} rx={8} fill="#111827" stroke="#0f172a" strokeWidth={3} className="brawl-pop" />
                          <rect x={-104} y={-26} width={44} height={18} rx={8} fill="#f8fafc" stroke="#0f172a" strokeWidth={3} className="brawl-pop2" />
                        </g>
                        {[[-110, -160], [104, -168], [0, -196]].map(([x, y], i) => (
                          <polygon key={i} className={i % 2 ? "brawl-pop" : "brawl-pop2"} transform={`translate(${x} ${y})`} points="0,-16 5,-5 16,-5 7,3 10,15 0,8 -10,15 -7,3 -16,-5 -5,-5" fill="#fde047" stroke="#0f172a" strokeWidth={3} />
                        ))}
                        <text x={0} y={-150} textAnchor="middle" fontSize={44} fill="#dc2626" stroke="#0f172a" strokeWidth={2} className="brawl-pop" style={{ fontFamily: "var(--font-bebas), Impact, sans-serif" }}>
                          #@$%!
                        </text>
                      </g>
                    );
                  if (item.kind === "dim")
                    return (
                      <rect
                        key="dim"
                        x={-400}
                        y={-400}
                        width={room.width + 800}
                        height={VH + 800}
                        fill="#000"
                        pointerEvents="none"
                        style={{ opacity: speaker ? 0.5 : 0, transition: "opacity 0.3s" }}
                      />
                    );
                  const n = item.n;
                  const s = (n.scale ?? 1) * (room.charScale ?? 1);
                  return (
                    <g
                      key={`npc-${n.id}`}
                      ref={(g) => setEl(n.id, { g })}
                      transform={`translate(${n.x} ${room.floorY})`}
                      display={n.offstage ? "none" : "inline"}
                      onPointerDown={(e) => {
                        if (watching) return;
                        e.stopPropagation();
                        talkTo(n);
                      }}
                    >
                      <g ref={(flip) => setEl(n.id, { flip })} transform={`scale(${(n.facing ?? 1) * s} ${s})`}>
                        <Character look={n.look} mood={n.mood} />
                      </g>
                    </g>
                  );
                })}
                {npcs.map((n) => {
                  const b = bubbles[n.id] ?? (!watching && line?.who === n.id ? { text: line.text } : null);
                  const label = n.action ? `${n.name} · tap to play` : n.name;
                  const w = label.length * 6.3 + 16;
                  return (
                    <g
                      key={`top-${n.id}`}
                      ref={(top) => setEl(n.id, { top })}
                      transform={`translate(${n.x} ${room.floorY - (CHAR_HEIGHT + 34) * (n.scale ?? 1) * (room.charScale ?? 1)})`}
                      pointerEvents="none"
                    >
                      <g ref={(tag) => setEl(n.id, { tag })} display="none">
                        <rect x={-w / 2} y={-12} width={w} height={17} rx={8.5} fill={n.action ? "#dc2626" : "#0b0f1a"} opacity={0.85} />
                        <text x={0} y={0.5} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff">{label}</text>
                      </g>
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
                <g ref={playerTag} pointerEvents="none" display={watching ? "none" : "inline"}>
                  <g transform={`translate(0 ${-(CHAR_HEIGHT * PLAYER_SCALE * (room.charScale ?? 1) + 12)})`}>
                    <rect x={-19} y={-17} width={38} height={17} rx={8.5} fill="#fde047" />
                    <text x={0} y={-4.5} textAnchor="middle" fontSize={11} fontWeight={800} fill="#0b0f1a">YOU</text>
                  </g>
                </g>
              </g>
            </g>
          )}
        </svg>

        {fx?.kind === "flash" && <div key={fx.n} className="fx-flash pointer-events-none absolute inset-0 bg-white" />}
        <div className={`pointer-events-none absolute inset-0 bg-black transition-opacity duration-200 ${fade ? "opacity-100" : "opacity-0"}`} />

        {started && (
          <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
            <div className="rounded-lg bg-black/70 px-3 py-1 backdrop-blur">
              <div className="font-display text-lg leading-tight tracking-wider sm:text-xl">{room?.name ?? "Loading"}</div>
              {script.length > 0 && (
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-300">
                  <span className="blink-dot inline-block h-1.5 w-1.5 rounded-full bg-red-500" />
                  Now: {team.name}
                </div>
              )}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              {devPicker && (
                <label className={`${btn} flex items-center gap-2`}>
                  <span className="hidden text-zinc-400 sm:inline">Following</span>
                  <select
                    className="max-w-36 bg-transparent font-semibold outline-none"
                    value={pinned ?? 0}
                    onChange={(e) => {
                      stopSpeaking();
                      setBubbles({});
                      setLine(null);
                      lineIdx.current.clear();
                      setPinned(Number(e.target.value) || null);
                    }}
                  >
                    <option value={0} className="bg-zinc-900">Live rotation</option>
                    {data.teams.map((t) => (
                      <option key={t.rosterId} value={t.rosterId} className="bg-zinc-900">
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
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
        )}

        {started && watching && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pb-3 pt-10 sm:px-5">
            {line && (
              <div key={line.text} className="mb-3">
                <span className="font-display inline-block rounded-t-md bg-red-600 px-3 py-0.5 text-base tracking-wider sm:text-xl">
                  {line.name}
                </span>
                <div className="rounded-b-md rounded-tr-md bg-black/85 px-3 py-2 text-base font-semibold leading-snug sm:px-4 sm:py-3 sm:text-2xl">
                  {line.text}
                </div>
              </div>
            )}
            <div className="flex justify-end">
              <button className={btn} onClick={explore}>Tune out</button>
            </div>
          </div>
        )}

        {started && !watching && !paused && (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
            {script.length > 0 ? <button className={btn} onClick={tuneIn}>Tune in to this</button> : <span />}
            {near && (
              <button className="font-display pointer-events-auto rounded-full bg-red-600 px-5 py-2 text-lg tracking-wider hover:bg-red-500" onClick={() => go(near.to)}>
                Enter {near.label} ↑
              </button>
            )}
          </div>
        )}

        {!started && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 p-5 text-center">
            <div className="font-display text-sm tracking-[0.3em] text-red-500 sm:text-base">Live now · Week {data.week}</div>
            <div className="font-display text-6xl leading-none sm:text-8xl">{data.league}</div>
            <p className="max-w-md text-sm text-zinc-300">
              The town your league lives in. Everything here is happening right now, whether you are watching or not. Explicit.
            </p>
            <button className={`${big} bg-red-600 hover:bg-red-500`} onClick={explore}>Walk in</button>
            <label className="flex items-center gap-2 text-xs text-zinc-400">
              <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />
              Voices {realVoices ? "" : "(robot voices until real ones are set up)"}
            </label>
          </div>
        )}

        {mapOpen && (
          <div className="absolute inset-0 overflow-y-auto bg-black/90 p-4 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-3xl tracking-wider">Where to?</h2>
              <button className={btn} onClick={() => setMapOpen(false)}>Close</button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className={btn} onClick={() => openOverlay("roster")}>Clubhouse: talk to any player</button>
              <button className={btn} onClick={() => openOverlay("showdown")}>Play 1v1</button>
              <button className={btn} onClick={() => openOverlay("press")}>Face the press</button>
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

      <div className="mt-2 text-xs text-zinc-500">
        {watching
          ? "Tuned in. Tap the scene or press any key to walk away; it carries on without you."
          : "Tap anywhere to walk · tap a person to talk · walk to a door to go inside"}
      </div>
    </div>
  );
}
