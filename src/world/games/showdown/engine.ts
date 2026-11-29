import type { Player, Team } from "@/lib/league";
import { LINES, ASIDES, type LineKey } from "./lines";

export type OffCall = "run" | "short" | "deep" | "fg";
export type DefCall = "blitz" | "cover" | "stuff";
export type Side = 0 | 1; // 0 = the visitor, 1 = the CPU

/** Regulation possessions (3 each). Overtime adds pairs, at most two pairs. */
export const REG = 6;
const MAX_POSS = REG + 4;
const START = 25;

// ---------- seeded RNG (mulberry32), state kept as a plain number so the game stays pure ----------

class Rng {
  constructor(public s: number) {}
  next() {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(lo: number, hi: number) {
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }
  pick<T>(xs: readonly T[]): T {
    return xs[Math.floor(this.next() * xs.length)];
  }
  weighted<K extends string>(w: Record<K, number>): K {
    const entries = Object.entries(w) as [K, number][];
    let r = this.next() * entries.reduce((a, [, v]) => a + v, 0);
    for (const [k, v] of entries) {
      r -= v;
      if (r <= 0) return k;
    }
    return entries[entries.length - 1][0];
  }
}

export const newSeed = () => (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;

// ---------- rosters ----------

export type Actor = { name: string; headshot: string | null; logo: boolean; tag: string };

export type Lineup = {
  team: Team;
  qb: Player | null;
  rbs: Player[];
  recs: Player[];
  k: Player | null;
  def: Player | null;
};

const byPos = (t: Team, pos: string[]) => {
  const all = t.players.filter((p) => pos.includes(p.pos));
  const starters = all.filter((p) => p.starter);
  return { starters, bench: all.filter((p) => !p.starter), all };
};

export function lineup(team: Team): Lineup {
  const first = (pos: string[]) => {
    const g = byPos(team, pos);
    return g.starters[0] ?? g.all[0] ?? null;
  };
  const group = (pos: string[]) => {
    const g = byPos(team, pos);
    return [...g.starters, ...g.bench];
  };
  return {
    team,
    qb: first(["QB"]),
    rbs: group(["RB"]),
    recs: group(["WR", "TE"]),
    k: first(["K"]),
    def: first(["DEF"]),
  };
}

const actor = (p: Player): Actor => ({
  name: p.name,
  headshot: p.headshot,
  logo: p.pos === "DEF",
  tag: [p.pos, p.nfl].filter(Boolean).join(" · "),
});
const ghost = (team: Team, what: string): Actor => ({
  name: what,
  headshot: team.avatar,
  logo: true,
  tag: "not on the roster",
});

/** Starters get most of the touches; bench guys get the occasional desperate look. */
function skill(rng: Rng, team: Team, pos: string[]): Player | null {
  const g = byPos(team, pos);
  if (!g.all.length) return null;
  if (g.starters.length && (!g.bench.length || rng.next() < 0.8)) return rng.pick(g.starters);
  return rng.pick(g.bench.length ? g.bench : g.all);
}

// ---------- team strength, derived only from real league data ----------

export function strength(t: Team, all: Team[]) {
  const games = t.wins + t.losses;
  const wp = games ? t.wins / games : 0.5;
  const avg = all.reduce((a, x) => a + x.points, 0) / Math.max(1, all.length) || 1;
  const pts = Math.max(-0.5, Math.min(0.5, t.points / avg - 1)) * 2;
  const st = Math.max(-1, Math.min(1, t.streak / 5));
  return (wp - 0.5) * 2 * 0.5 + pts * 0.35 + st * 0.15;
}

/** Rick's betting line: positive means `a` is favoured by that many points. */
export const spread = (a: Team, b: Team, all: Team[]) =>
  Math.round((strength(a, all) - strength(b, all)) * 7 * 2) / 2;

// ---------- play resolution ----------

type Edge = "good" | "neutral" | "bad";
const EDGE: Record<Exclude<OffCall, "fg">, Record<DefCall, Edge>> = {
  run: { cover: "good", blitz: "neutral", stuff: "bad" },
  short: { blitz: "good", stuff: "neutral", cover: "bad" },
  deep: { stuff: "good", cover: "neutral", blitz: "bad" },
};

type Kind =
  | "fumble"
  | "stuffed"
  | "run_short"
  | "run_gain"
  | "run_big"
  | "int"
  | "inc"
  | "sack"
  | "pass_short"
  | "pass_gain"
  | "pass_big";

const TABLE: Record<Exclude<OffCall, "fg">, Record<Edge, Partial<Record<Kind, number>>>> = {
  run: {
    good: { fumble: 2, stuffed: 8, run_short: 30, run_gain: 38, run_big: 22 },
    neutral: { fumble: 3, stuffed: 18, run_short: 40, run_gain: 30, run_big: 9 },
    bad: { fumble: 5, stuffed: 45, run_short: 35, run_gain: 13, run_big: 2 },
  },
  short: {
    good: { int: 2, inc: 18, sack: 3, pass_short: 30, pass_gain: 32, pass_big: 15 },
    neutral: { int: 4, inc: 28, sack: 6, pass_short: 32, pass_gain: 24, pass_big: 6 },
    bad: { int: 10, inc: 38, sack: 8, pass_short: 28, pass_gain: 14, pass_big: 2 },
  },
  deep: {
    good: { int: 5, inc: 35, sack: 3, pass_big: 57 },
    neutral: { int: 9, inc: 52, sack: 7, pass_big: 32 },
    bad: { int: 14, inc: 44, sack: 24, pass_big: 18 },
  },
};
const GOOD: Kind[] = ["run_short", "run_gain", "run_big", "pass_short", "pass_gain", "pass_big"];

const YARDS: Record<Kind, [number, number]> = {
  fumble: [0, 0],
  stuffed: [-3, 0],
  run_short: [1, 4],
  run_gain: [4, 9],
  run_big: [10, 30],
  int: [0, 0],
  inc: [0, 0],
  sack: [-9, -4],
  pass_short: [3, 7],
  pass_gain: [8, 16],
  pass_big: [18, 40],
};

export type Event = "none" | "first" | "td" | "downs" | "fg_good" | "fg_miss" | "turnover" | "pick6" | "scoop6";

export type Play = {
  off: Side;
  offCall: OffCall;
  defCall: DefCall;
  edge: Edge | null;
  kind: Kind | "fg";
  yards: number;
  event: Event;
  actor: Actor;
  defender: Actor;
  from: number;
  to: number;
  headline: string;
  text: string;
};

export type Game = {
  seed: number;
  rng: number;
  first: Side;
  score: [number, number];
  /** Index of the current possession (0-based). */
  poss: number;
  offense: Side;
  ballOn: number;
  down: number;
  toGo: number;
  /** The current possession is over; waiting for the next drive. */
  driveOver: boolean;
  over: boolean;
  last: Play | null;
  /** Running tally for the end screen. */
  drives: { side: Side; result: string }[];
};

export const offenseOf = (g: Pick<Game, "first">, i: number): Side => ((g.first + i) % 2) as Side;

export function newGame(seed: number): Game {
  const rng = new Rng(seed);
  const first: Side = rng.next() < 0.5 ? 0 : 1;
  return {
    seed,
    rng: rng.s,
    first,
    score: [0, 0],
    poss: 0,
    offense: first,
    ballOn: START,
    down: 1,
    toGo: 10,
    driveOver: false,
    over: false,
    last: null,
    drives: [],
  };
}

/** Whether the game is decided once `completed` possessions are in the books. */
function finished(g: Game, completed: number, score: [number, number]) {
  let end = REG;
  while (completed > end) end += 2;
  const diff = score[0] - score[1];
  if (completed === end) return diff !== 0 || end >= MAX_POSS;
  if (diff === 0) return false;
  const trailing: Side = diff > 0 ? 1 : 0;
  let left = 0;
  for (let i = completed; i < end; i++) if (offenseOf(g, i) === trailing) left++;
  return Math.abs(diff) > 7 * left;
}

export function nextDrive(g: Game): Game {
  const poss = g.poss + 1;
  return {
    ...g,
    poss,
    offense: offenseOf(g, poss),
    ballOn: START,
    down: 1,
    toGo: 10,
    driveOver: false,
  };
}

export const inOvertime = (g: Game) => g.poss >= REG;

/** Possessions the given side still has after the current one, within the current period. */
function drivesLeft(g: Game, side: Side) {
  let end = REG;
  while (g.poss >= end) end += 2;
  let n = 0;
  for (let i = g.poss + 1; i < end; i++) if (offenseOf(g, i) === side) n++;
  return n;
}

// ---------- CPU play calling ----------

export function cpuOffense(g: Game): OffCall {
  const rng = new Rng(g.rng ^ 0x9e3779b9);
  const cpuDiff = g.score[1] - g.score[0];
  if (g.down === 4) {
    const desperate = cpuDiff < -3 && drivesLeft(g, 1) === 0;
    const tieOrWin = cpuDiff >= -3 && cpuDiff <= 0 && drivesLeft(g, 1) === 0;
    if (!desperate && (tieOrWin || g.toGo > 2 || rng.next() < 0.5)) return "fg";
  }
  if (g.toGo <= 3) return rng.weighted({ run: 55, short: 35, deep: 10 });
  if (g.toGo <= 7) return rng.weighted({ run: 35, short: 45, deep: 20 });
  return rng.weighted({ run: 20, short: 45, deep: 35 });
}

export function cpuDefense(g: Game): DefCall {
  const rng = new Rng(g.rng ^ 0x85ebca6b);
  if (g.toGo <= 3) return rng.weighted({ stuff: 50, blitz: 30, cover: 20 });
  if (g.toGo <= 7) return rng.weighted({ stuff: 34, blitz: 33, cover: 33 });
  return rng.weighted({ cover: 45, blitz: 35, stuff: 20 });
}

// ---------- commentary ----------

const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
const streakTxt = (t: Team) =>
  t.streak <= -2
    ? `has lost ${-t.streak} straight`
    : t.streak >= 2
      ? `has won ${t.streak} straight`
      : t.streak === -1
        ? "lost last week"
        : t.streak === 1
          ? "actually won last week"
          : "has no streak to speak of";

function fill(tpl: string, vars: Record<string, string>) {
  return tpl.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? k);
}

function say(rng: Rng, key: LineKey, vars: Record<string, string>) {
  return fill(rng.pick(LINES[key]), vars);
}

// ---------- the main step ----------

export function playDown(
  g: Game,
  offCall: OffCall,
  defCall: DefCall,
  ups: [Lineup, Lineup],
  all: Team[],
): Game {
  const rng = new Rng(g.rng);
  const off = g.offense;
  const def: Side = off === 0 ? 1 : 0;
  const O = ups[off];
  const D = ups[def];
  const d = strength(O.team, all) - strength(D.team, all);
  const f = 0.12 * d;
  const score: [number, number] = [g.score[0], g.score[1]];
  const asides: string[] = [];

  const defender: Actor = D.def ? actor(D.def) : ghost(D.team, `the ${D.team.manager} defense`);
  if (!D.def && rng.next() < 0.15) asides.push(fill(rng.pick(ASIDES.no_def), { dm: D.team.manager }));

  const passer = (): Actor => {
    if (O.qb) return actor(O.qb);
    const sub = O.rbs[0] ?? O.recs[0];
    asides.push(fill(rng.pick(ASIDES.no_qb), { m: O.team.manager, p: sub?.name ?? "nobody" }));
    return sub ? actor(sub) : ghost(O.team, "a fan pulled out of section 112");
  };

  const vars: Record<string, string> = {
    m: O.team.manager,
    dm: D.team.manager,
    rec: `${O.team.wins}-${O.team.losses}`,
    drec: `${D.team.wins}-${D.team.losses}`,
    rank: ordinal(O.team.rank),
    drank: ordinal(D.team.rank),
    streak: streakTxt(O.team),
    dstreak: streakTxt(D.team),
    pts: String(Math.round(O.team.points)),
    dpts: String(Math.round(D.team.points)),
    moves: String(O.team.moves),
    d: defender.name,
  };

  let play: Play;
  let ballOn = g.ballOn;
  let down = g.down;
  let toGo = g.toGo;
  let driveOver = false;
  let driveResult = "";

  if (offCall === "fg") {
    const k: Actor = O.k ? actor(O.k) : O.qb ? actor(O.qb) : ghost(O.team, "the water boy");
    if (!O.k) asides.push(fill(rng.pick(ASIDES.no_k), { m: O.team.manager, k: k.name }));
    const dist = ballOn + 17;
    let p = 0.97 - Math.max(0, dist - 22) * 0.013 + f * 0.5;
    if (!O.k) p -= 0.2;
    if (defCall === "blitz") p -= 0.06;
    p = Math.max(0.15, Math.min(0.98, p));
    const good = rng.next() < p;
    vars.k = k.name;
    vars.p = k.name;
    vars.dist = String(dist);
    if (good) score[off] += 3;
    driveOver = true;
    driveResult = good ? "FG" : "Missed FG";
    play = {
      off,
      offCall,
      defCall,
      edge: null,
      kind: "fg",
      yards: 0,
      event: good ? "fg_good" : "fg_miss",
      actor: k,
      defender,
      from: g.ballOn,
      to: good ? -10 : g.ballOn,
      headline: good ? `Good from ${dist}!` : `No good from ${dist}`,
      text: say(rng, good ? "fg_good" : "fg_miss", vars),
    };
  } else {
    const edge = EDGE[offCall][defCall];
    const weights: Partial<Record<Kind, number>> = {};
    for (const [k, w] of Object.entries(TABLE[offCall][edge]) as [Kind, number][]) {
      weights[k] = Math.max(0.2, w * (GOOD.includes(k) ? 1 + f : 1 - f));
    }
    const kind = rng.weighted(weights as Record<Kind, number>);
    const [lo, hi] = YARDS[kind];
    let yards = rng.int(lo, hi);
    const isRun = offCall === "run";

    let a: Actor;
    let q: Actor | null = null;
    if (isRun) {
      const rb = skill(rng, O.team, ["RB"]);
      if (rb) a = actor(rb);
      else {
        asides.push(fill(rng.pick(ASIDES.no_rb), { m: O.team.manager }));
        a = O.qb ? actor(O.qb) : passer();
      }
    } else {
      q = passer();
      const target = skill(rng, O.team, ["WR", "TE"]) ?? skill(rng, O.team, ["RB"]);
      a = kind === "sack" || kind === "int" ? q : target ? actor(target) : q;
      vars.t = target ? target.name : "nobody in particular";
    }
    vars.p = a.name;
    vars.q = q?.name ?? a.name;

    let event: Event = "none";
    let key: LineKey = kind;
    if (yards >= ballOn) yards = ballOn;
    let to = ballOn - yards;

    if (kind === "fumble" || kind === "int") {
      const six = rng.next() < (kind === "int" ? 0.12 : 0.08);
      driveOver = true;
      if (six) {
        score[def] += 7;
        event = kind === "int" ? "pick6" : "scoop6";
        key = kind === "int" ? "pick6" : "scoop6";
        to = 50;
        driveResult = kind === "int" ? "Pick-six" : "Fumble TD";
      } else {
        event = "turnover";
        driveResult = kind === "int" ? "INT" : "Fumble";
      }
    } else if (to <= 0) {
      score[off] += 7;
      event = "td";
      key = isRun ? "td_run" : "td_pass";
      to = -6;
      driveOver = true;
      driveResult = "TD";
    } else {
      to = Math.min(48, to);
      yards = ballOn - to;
      if (kind !== "inc" && yards >= toGo) {
        event = "first";
        down = 1;
        toGo = Math.min(10, to);
      } else {
        down += 1;
        toGo -= yards;
        if (down > 4) {
          event = "downs";
          driveOver = true;
          driveResult = "Turnover on downs";
        }
      }
      ballOn = to;
    }

    vars.y = String(Math.abs(yards));
    let text = say(rng, key, vars);
    if (event === "first" && rng.next() < 0.45) text += " " + say(rng, "first", vars);
    if (event === "downs") text += " " + say(rng, "downs", vars);

    const headline =
      event === "td"
        ? "TOUCHDOWN"
        : event === "pick6"
          ? "PICK SIX"
          : event === "scoop6"
            ? "SCOOP AND SCORE"
            : kind === "int"
              ? "INTERCEPTED"
              : kind === "fumble"
                ? "FUMBLE"
                : event === "downs"
                  ? "TURNOVER ON DOWNS"
                  : kind === "sack"
                    ? `SACKED, -${Math.abs(yards)}`
                    : kind === "inc"
                      ? "INCOMPLETE"
                      : yards <= 0
                        ? `STUFFED${yards < 0 ? `, ${yards}` : ""}`
                        : event === "first"
                          ? `+${yards}, FIRST DOWN`
                          : `+${yards}`;

    play = {
      off,
      offCall,
      defCall,
      edge,
      kind,
      yards,
      event,
      actor: a,
      defender,
      from: g.ballOn,
      to: kind === "inc" ? g.ballOn : to,
      headline,
      text,
    };
  }

  if (asides.length) play.text = asides.join(" ") + " " + play.text;
  play.text = play.text
    .replace(/\b1 yards\b/g, "1 yard")
    .replace(/\b0 yards\b/g, "zero yards")
    .replace(/(^|[.!?]\s+)the /g, (_, a: string) => `${a}The `);

  const next: Game = {
    ...g,
    rng: rng.s,
    score,
    ballOn,
    down,
    toGo,
    driveOver,
    last: play,
    drives: driveOver ? [...g.drives, { side: off, result: driveResult }] : g.drives,
  };
  if (driveOver && finished(g, g.poss + 1, score)) next.over = true;
  return next;
}

export function verdict(seed: number, loser: Team, winner: Team, ls: number, ws: number) {
  const rng = new Rng(seed ^ 0x27d4eb2d);
  return fill(rng.pick(LINES.verdict), {
    l: loser.manager,
    w: winner.manager,
    ls: String(ls),
    ws: String(ws),
    lrec: `${loser.wins}-${loser.losses}`,
    lrank: ordinal(loser.rank),
    lstreak: streakTxt(loser),
    lpts: String(Math.round(loser.points)),
    margin: String(ws - ls),
  });
}

export function tieVerdict(seed: number, a: Team, b: Team) {
  const rng = new Rng(seed ^ 0x165667b1);
  return fill(rng.pick(LINES.tie), { a: a.manager, b: b.manager });
}
