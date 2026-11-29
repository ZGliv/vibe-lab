import { cast, gmLook } from "../Character";
import type { Mood, NpcSpec, RoomCtx, RoomDef, Story, Team } from "../types";

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */

const WIDTH = 2520;
const FLOOR = 465;
const DOORS = [
  { x: 172, to: "studio", label: "LJR Studios" },
  { x: 492, to: "stadium", label: "The Stadium" },
  { x: 758, to: "locker", label: "Locker Room" },
  { x: 1100, to: "office", label: "League Office" },
  { x: 1489, to: "bar", label: "The Waiver Wire" },
  { x: 1717, to: "press", label: "Press Room" },
  { x: 2002, to: "owner", label: "Owner's Suite" },
  { x: 2352, to: "practice", label: "Practice Field" },
] as const;

/** Where the followed manager stands, under the spotlight, in view from spawn. */
const FOLLOW_X = 925;
/** The rest of the street-corner argument, also in view from spawn. */
const CROWD_X = [280, 380, 620];
/** Everyone else, strung along the rest of the street in standings order. */
const REST_X = [1180, 1405, 1565, 1645, 1810, 1910, 2075, 2440];
/** Keep tagalongs from standing in front of the news van logo and the moving truck. */
const KEEP_CLEAR = [
  [1200, 1370],
  [2150, 2335],
];
const FAN_X = FOLLOW_X + 112;

const BEBAS = { fontFamily: "var(--font-bebas), Impact, sans-serif" };
const INK = "#0f172a";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const rec = (t: Team) => `${t.wins}-${t.losses}`;
const pts = (t: Team) => t.points.toFixed(0);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${s}`;
}
/** Font size that keeps `text` inside `w` units (Bebas is roughly 0.42em per glyph). */
const fit = (text: string, w: number, max: number) => Math.min(max, w / (Math.max(1, text.length) * 0.42));

const id = (t: Team) => `gm-${t.rosterId}`;

type Street = ReturnType<typeof street>;

function street({ data, team }: RoomCtx) {
  const teams = data.teams;
  const byRank = [...teams].sort((a, b) => a.rank - b.rank);
  const byPoints = [...teams].sort((a, b) => b.points - a.points);
  const leader = byRank[0];
  const worst = byRank[byRank.length - 1];
  const coldest = [...teams].sort((a, b) => a.streak - b.streak || b.rank - a.rank)[0];
  const hottest = [...teams].sort((a, b) => b.streak - a.streak || a.rank - b.rank)[0];
  const busiest = [...teams].sort((a, b) => b.moves - a.moves || a.rosterId - b.rosterId)[0];
  const unloved = [...teams].sort((a, b) => a.approval - b.approval || b.rank - a.rank)[0];
  /** "Collapsing" = the longest losing streak, or the last-place team if nobody is losing. */
  const collapsing = coldest.streak < 0 ? coldest : worst;
  const latest: Story | undefined = data.stories[0];
  const latestTeam = latest ? teams.find((t) => t.rosterId === latest.rosterId) : undefined;
  const truck = teams.filter((t) => t.streak <= -4).sort((a, b) => a.streak - b.streak);

  // The street-corner crowd: followed team plus the week's main characters.
  const crowd: Team[] = [team];
  for (const t of [leader, collapsing, busiest, worst, hottest, byRank[team.rank - 2], byRank[team.rank], ...byRank]) {
    if (t && crowd.length < 1 + CROWD_X.length && !crowd.includes(t)) crowd.push(t);
  }
  const rest = byRank.filter((t) => !crowd.includes(t));
  const home = new Map<number, number>();
  home.set(team.rosterId, FOLLOW_X);
  crowd.slice(1).forEach((t, i) => home.set(t.rosterId, CROWD_X[i]));
  rest.forEach((t, i) => home.set(t.rosterId, REST_X[i] ?? REST_X[REST_X.length - 1]));

  const storyOf = (t: Team) => data.stories.find((s) => s.rosterId === t.rosterId && (s.added.length || s.dropped.length));
  const pointsRank = (t: Team) => byPoints.indexOf(t) + 1;

  return {
    data, team, teams, byRank, leader, worst, coldest, hottest, busiest, unloved, collapsing,
    latest, latestTeam, truck, crowd, home, storyOf, pointsRank,
  };
}

/** The nearest free spot next to `x`: not a doorway, not off the street, not on top of anyone else. */
function besideX(x: number, taken: number[]) {
  for (let d = 100; d < WIDTH; d += 5) {
    for (const c of [x + d, x - d]) {
      if (c < 70 || c > WIDTH - 70) continue;
      if (DOORS.some((door) => Math.abs(door.x - c) < 60)) continue;
      if (KEEP_CLEAR.some(([a, b]) => c > a && c < b)) continue;
      if (taken.some((o) => Math.abs(o - c) < 80)) continue;
      return c;
    }
  }
  return x;
}

/* ------------------------------------------------------------------ */
/* Manager writing                                                     */
/* ------------------------------------------------------------------ */

function moodOf(t: Team): Mood {
  if (t.moves >= 4 || t.streak <= -4) return "panic";
  if (t.streak <= -2) return "sad";
  if (t.streak >= 4) return "smug";
  if (t.streak >= 2) return "happy";
  if (t.streak < 0) return "angry";
  return t.rank <= 3 ? "smug" : "neutral";
}

function moveOf(t: Team): Pick<NpcSpec, "behavior" | "range" | "speed"> {
  if (t.moves >= 4) return { behavior: "pace", range: 55, speed: 150 }; // frantic
  if (t.streak <= -3) return { behavior: "pace", range: 45, speed: 55 }; // sad pacing
  if (t.streak >= 4) return { behavior: "wander", range: 40, speed: 40 }; // victory stroll
  return { behavior: "wander", range: 45, speed: 60 };
}

function streakLine(t: Team) {
  const n = Math.abs(t.streak);
  const v = t.rosterId % 2;
  if (t.streak <= -6)
    return v
      ? `${n} straight losses. I'm not in a slump, I'm in a basement with no stairs.`
      : `${n} losses in a row. The streak has its own GM now. It's doing better than me.`;
  if (t.streak <= -3)
    return v
      ? `Lost ${n} straight. My lineup isn't cursed, it's just shit. Cursed would be interesting.`
      : `${n} straight Ls. I set my lineup with my eyes closed now. Same result, less pain.`;
  if (t.streak < 0) return `Lost ${n} straight. Nobody panic. I'm panicking, but nobody else panic.`;
  if (t.streak === 0) return `No streak either way. I'm a 50-yard field goal in the wind. Who the fuck knows.`;
  if (t.streak <= 2) return `Won ${n} straight. Momentum. Vibes. Do NOT jinx it, you vultures.`;
  if (t.streak <= 5)
    return v ? `${n} straight wins. I don't set lineups anymore, I bless them.` : `${n}-game win streak. I'd apologize to my opponents but I'm not sorry.`;
  return v
    ? `${n} straight wins. I'm not saying I'm a genius. The standings are saying it.`
    : `${n} in a row. Just mail me the trophy and save everyone the embarrassment.`;
}

function rankLine(t: Team, s: Street) {
  const n = s.teams.length;
  if (t.rank === 1) return `First place, ${rec(t)}. I'd say good game, but none of them were.`;
  if (t.rank === n) return `Dead last at ${rec(t)}. ${ordinal(n)} of ${n}. Rock bottom has a basement and I live there.`;
  if (t.rank <= 4) return `${ordinal(t.rank)} at ${rec(t)}. Playoff spot. Get used to my taillights, peasants.`;
  if (t.rank >= n - 3) return `${ordinal(t.rank)} at ${rec(t)}. Not last. That's the nicest thing anyone's said to me all year.`;
  return `${ordinal(t.rank)} at ${rec(t)}. Dead center. The beige paint of fantasy teams.`;
}

function aboveLine(t: Team, above: Team) {
  const gap = above.wins - t.wins;
  return gap <= 0
    ? `${above.manager}, we have the same wins and you're ahead on a technicality. I'm coming for you, asshole.`
    : `${above.manager}, you're ${rec(above)}, only ${plural(gap, "win")} up on me. Check your mirrors, asshole.`;
}

function belowLine(t: Team, below: Team) {
  return t.rosterId % 2
    ? `${below.manager} is ${rec(below)}, right behind me. Stop sniffing my bumper, I can hear you breathing.`
    : `${below.manager} at ${rec(below)} keeps talking to me like we're peers. We are not peers. Barely.`;
}

function rivalLine(t: Team, s: Street) {
  if (t === s.leader) return `${s.worst.manager} is ${rec(s.worst)}. I'd send condolences but I don't do charity.`;
  if (t === s.worst) return `${s.leader.manager} is ${rec(s.leader)}. Somebody audit that lineup. Nobody is THAT lucky.`;
  return t.rosterId % 2
    ? `${s.leader.manager} at ${rec(s.leader)} struts down this street like they own it. They kinda do. I hate it here.`
    : `Whatever happens, I'm not ${s.worst.manager}. ${rec(s.worst)}. That's my entire self-esteem now.`;
}

function movesLine(t: Team) {
  const m = t.moves;
  if (m === 0) return `Zero roster moves this week. Not lazy. Loyal. To players who don't deserve it.`;
  if (m < 4) return `${plural(m, "roster move")} this week. Measured. Surgical. Mostly crying.`;
  return `${m} moves in seven days. The waiver wire sends me a birthday card.`;
}

function storyLine(st: Story) {
  if (st.added.length && st.dropped.length)
    return `Grabbed ${st.added[0]}, dumped ${st.dropped[0]}. Do not ask me to explain either decision.`;
  if (st.added.length) return `Picked up ${st.added[0]}. Genius move. Check back never.`;
  return `Cut ${st.dropped[0]} and signed nobody. Addition by subtraction, dumbasses.`;
}

function pointsLine(t: Team, s: Street) {
  const pr = s.pointsRank(t);
  if (pr + 3 <= t.rank) return `${pts(t)} points, ${ordinal(pr)} in scoring, and I'm ${rec(t)}? Unluckiest motherfucker on this street.`;
  if (pr >= t.rank + 3) return `Only ${pts(t)} points and I'm ${rec(t)}. Shut up. Wins are wins, nerds.`;
  return `${pts(t)} points, ${ordinal(pr)} in scoring. Exactly as mediocre as my record says.`;
}

function managerLines(t: Team, s: Street) {
  const above = s.byRank[t.rank - 2];
  const below = s.byRank[t.rank];
  const st = s.storyOf(t);
  const lines = [streakLine(t), rankLine(t, s)];
  if (above) lines.push(aboveLine(t, above));
  lines.push(rivalLine(t, s));
  if (below) lines.push(belowLine(t, below));
  lines.push(movesLine(t));
  if (st) lines.push(storyLine(st));
  lines.push(pointsLine(t, s));
  if (t === s.unloved) lines.push(`Owner approval: ${t.approval}%. The people following me aren't fans, they're a search party.`);
  return lines;
}

/* ------------------------------------------------------------------ */
/* Room                                                                */
/* ------------------------------------------------------------------ */

const room: RoomDef = {
  id: "hub",
  name: "Main Street",
  width: WIDTH,
  floorY: FLOOR,
  spawnX: 670,
  charScale: 0.8,
  doors: DOORS.map((d) => ({ ...d })),

  blurb: (ctx) => {
    const s = street(ctx);
    const c = s.collapsing;
    const fall = c.streak < 0 ? `${c.manager} is ${-c.streak} losses deep` : `${c.manager} is stuck at ${rec(c)}`;
    return `${s.leader.manager} owns the street at ${rec(s.leader)}, ${fall}, and ${s.busiest.manager} won't stop making moves.`;
  },

  npcs: (ctx) => {
    const s = street(ctx);
    const managers: NpcSpec[] = s.teams.map((t) => {
      const followed = t.rosterId === ctx.team.rosterId;
      const move = moveOf(t);
      return {
        id: id(t),
        name: followed ? `★ ${t.manager}` : t.manager,
        role: "GM",
        look: gmLook(t),
        x: s.home.get(t.rosterId) ?? FOLLOW_X,
        scale: 0.95 + (t.rosterId % 3) * 0.04,
        mood: moodOf(t),
        ...move,
        // The followed manager stays in the spotlight.
        ...(followed ? { range: 18 } : {}),
        speed: Math.max(move.speed ?? 60, 90), // so a re-shuffled street re-forms quickly
        facing: (t.rosterId % 2 ? 1 : -1) as 1 | -1,
        voice: "gm",
        lines: managerLines(t, s),
      };
    });

    const F = ctx.team;
    const taken = [FAN_X, ...s.home.values()];
    const tail = (t: Team) => {
      const x = besideX(s.home.get(t.rosterId) ?? FOLLOW_X, taken);
      taken.push(x);
      return x;
    };

    const fanA: NpcSpec = {
      id: "fanA",
      name: "Gus (Season Tickets)",
      look: cast("fan"),
      x: FAN_X,
      scale: 0.95,
      mood: F.streak < 0 ? "angry" : "happy",
      behavior: "wander",
      range: 14,
      speed: 110,
      voice: "fan",
      lines: [
        `${F.manager}! ${rec(F)}! I bought season tickets for THIS?`,
        F.streak < 0
          ? `${-F.streak} straight losses, ${F.manager}! I've been drunk for all of them and it hasn't helped!`
          : `${F.streak} straight, baby! ${F.manager}, I'd take a bullet for you. A small one. In the foot.`,
        `${ordinal(F.rank)} place! I'm following ${F.manager} until they fix it or I get a restraining order!`,
        F.moves >= 3
          ? `${F.moves} moves this week, ${F.manager}! I can't even learn the names before you cut them!`
          : `${plural(F.moves, "move")} this week, ${F.manager}? The waiver wire is RIGHT THERE. It's a bar. Go in.`,
        `Approval rating ${F.approval}%! I'm in the other ${100 - F.approval}% and I'm LOUD about it!`,
      ],
    };

    const U = s.unloved;
    const fanB: NpcSpec = {
      id: "fanB",
      name: "Furious Fran",
      look: cast("fan"),
      x: tail(U),
      scale: 0.92,
      mood: "angry",
      behavior: "pace",
      range: 35,
      speed: 120,
      voice: "fan",
      lines: [
        `${U.manager}! ${U.approval}% approval! The lowest on the street and I'm here to make sure you hear it!`,
        `${rec(U)}, ${U.manager}! I've followed you past ${DOORS.length} buildings and you haven't turned around once, coward!`,
        U.streak < 0 ? `${-U.streak} straight losses! I'm not leaving this sidewalk until that number is ZERO!` : `${ordinal(U.rank)} place! I'm not leaving until you're ${ordinal(Math.max(1, U.rank - 1))}!`,
        `Hey ${s.leader.manager}! Trade places with ${U.manager}! Just for a week! I'm begging!`,
        `I made a sign. It says "${U.manager} OUT." The other side says "${U.manager} STILL OUT."`,
      ],
    };

    const L = s.latestTeam;
    const st = s.latest;
    const deb: NpcSpec = {
      id: "deb",
      name: "Deb (Live)",
      look: cast("deb"),
      x: L ? tail(L) : 1450,
      mood: "neutral",
      behavior: "wander",
      range: 30,
      speed: 150,
      voice: "deb",
      lines: st && L
        ? [
            `Deb, live on Main Street. ${st.headline}.`,
            `That move went through ${st.when}. ${L.manager} declined to comment by sprinting away from me.`,
            st.added.length ? `Sources confirm ${st.added[0]} has been added. Sources also confirm nobody understands why.` : `A roster spot just opened up for ${L.manager}. So did several questions.`,
            `${L.manager} is now ${rec(L)} and ${ordinal(L.rank)}. I've covered wars with more coherent strategy.`,
            `${st.sub} Back to you in the studio.`,
          ]
        : [
            `Deb, live on Main Street, where not one roster move has happened. I've never been so bored.`,
            `${s.leader.manager} leads at ${rec(s.leader)}. That's the news. Back to you.`,
            `I was promised chaos. I was given a sidewalk.`,
          ],
    };

    const M = s.busiest;
    const ms = s.storyOf(M);
    const sal: NpcSpec = {
      id: "sal",
      name: "Sweaty Sal (Waiver Beat)",
      look: cast("reporter"),
      x: tail(M),
      scale: 0.96,
      mood: "panic",
      behavior: "wander",
      range: 40,
      speed: 130,
      voice: "reporter",
      lines: [
        M.moves
          ? `${M.manager}! ${M.moves} moves in seven days! Is that a strategy or a cry for help?`
          : `Nobody's made a single move this week. I'm the waiver beat guy. I'm unemployed.`,
        ms ? `${M.manager}, about ${ms.added[0] ?? ms.dropped[0]}. Was that a plan or a sneeze?` : `${M.manager}, any comment on the silence? No? Great, more silence.`,
        `I've filed ${s.data.stories.length} transaction stories off this street. My editor thinks I'm making them up. I am not.`,
        `${M.manager} is ${rec(M)}. Every move made it worse or didn't matter. Print it.`,
        `Off the record? ${s.collapsing.manager} should be making MORE moves. On the record? Same thing.`,
      ],
    };

    return [...managers, fanA, fanB, deb, sal];
  },

  script: (ctx) => {
    const s = street(ctx);
    const { leader: L, collapsing: C, busiest: M, worst: W, team: F } = s;
    const lines: { who: string; text: string }[] = [];
    const add = (who: Team | string, text: string) => lines.push({ who: typeof who === "string" ? who : id(who), text });
    const inCrowd = (t: Team) => s.crowd.includes(t);

    add(
      "fanA",
      C.streak < 0 && C !== L
        ? `Look at this street! ${L.manager} at ${rec(L)} and ${C.manager} losing ${-C.streak} straight. Same town, different planets!`
        : `Look at this street! ${L.manager} at ${rec(L)}, ${W.manager} at ${rec(W)}. Same town, different planets!`,
    );
    add(
      L,
      L.streak > 0
        ? `${plural(L.streak, "straight win")}, ${C.manager}. That's not a streak. That's a weather forecast.`
        : `First place at ${rec(L)}. Lost last week and I'm STILL looking down at every one of you.`,
    );

    if (C !== L) {
      add(C, C.streak < 0 ? `${-C.streak} in a row, sure. But have you considered: shut the fuck up?` : `I'm ${rec(C)}. I'm aware. The whole street is aware. The pigeons are aware.`);
      add("fanA", `I painted my face for ${rec(C)}?! The paint has a better record than you! The paint is undefeated!`);
      add(L, `Enjoy ${ordinal(C.rank)}, ${C.manager}. I'll wave from the playoff bus.`);
      add(C, `${pts(L)} points, ${L.manager}. Regression is coming for you. I can smell it.`);
      add(L, `What you smell is ${pts(C)} points of rotting lineup decisions.`);
      if (C.streak <= -4) add("fanA", `There's a moving truck idling down the street with ${C.manager}'s name on it! I chipped in for gas!`);
    }

    if (M.moves >= 2) {
      add(
        M,
        M !== L && M !== C
          ? `Can we talk about the REAL news? ${M.moves} moves this week. I'm basically the league's HR department.`
          : `And yes, I made ${M.moves} moves this week. The waiver wire is my emotional support animal.`,
      );
      const ms = s.storyOf(M);
      if (ms?.added.length)
        add("fanA", `You grabbed ${ms.added[0]}${ms.dropped.length ? ` and cut ${ms.dropped[0]}` : ""}! That's not a process, that's a panic attack!`);
      add(M !== L ? L : C, M !== L ? `${M.moves} moves and you're still ${ordinal(M.rank)}, ${M.manager}. Rearranging deck chairs on the Titanic.` : `${M.moves} moves while sitting at ${rec(L)}. Even the winning is greedy.`);
      if (M !== L) add(M, `At least I'm TRYING, ${L.manager}. Some of us weren't born on third base with a bye week.`);
    } else {
      add("fanA", `Nobody on this street made more than ${plural(M.moves, "move")} this week! A league of cowards!`);
    }

    if (F !== L && F !== C && F !== M) {
      const fLine =
        F.streak <= -3
          ? `Can everyone stop yelling? I'm ${rec(F)} with ${-F.streak} straight losses and nobody's even yelling at ME. Rude.`
          : F.streak >= 3
            ? `Meanwhile I've won ${F.streak} straight at ${rec(F)} and nobody on this street says a word. Jealous pricks.`
            : `I'm ${rec(F)}, ${ordinal(F.rank)}. Not collapsing, not cruising. I'm the part of the movie where you go pee.`;
      add(F, fLine);
      add("fanA", `${F.manager}! ${F.approval}% approval! The spotlight's on you, buddy! Do something!`);
    } else {
      add(F, `Everybody shut up. I'm ${rec(F)}, ${ordinal(F.rank)}. The spotlight's on ME. You're all background extras.`);
    }

    if (W !== C && W !== F && W !== L && inCrowd(W)) add(W, `I'm ${rec(W)}. Dead last. And nobody even mentioned me. Somehow that's worse.`);
    add(F === W ? L : F, F === W ? `${F.manager}, you're last. The spotlight is just there so search and rescue can find you.` : `At least none of us are ${W.manager}. ${rec(W)}. Dead last. Say it with me.`);
    add("fanA", `Same time next week, losers. Bring your excuses, I'll bring my beer.`);
    return lines;
  },

  Background: (ctx) => <StreetBack {...ctx} />,
};

export default room;

/* ------------------------------------------------------------------ */
/* Overlays                                                            */
/* ------------------------------------------------------------------ */

function StreetBack(ctx: RoomCtx) {
  const s = street(ctx);
  const { leader: L, worst: W, collapsing: C, busiest: M, unloved: U, team: F } = s;
  const latestMgr = s.latestTeam?.manager;

  const tickerItems = [
    `WEEK ${ctx.data.week}`,
    ...s.byRank.map((t) => `${t.rank}. ${t.manager} ${rec(t)}${t.streak ? ` (${t.streak > 0 ? "W" : "L"}${Math.abs(t.streak)})` : ""}`),
    ...ctx.data.stories.slice(0, 6).map((st) => st.headline.toUpperCase()),
  ];
  const ticker = tickerItems.join("   ★   ") + "   ★   ";
  const tickW = Math.round(ticker.length * 8.6);

  const leaderTxt = `#1 ${L.name} · ${rec(L)}`;
  const truck = s.truck[0];

  return (
    <>
      <image href="/art/hub-a.jpg" x={0} y={0} width={1261} height={540} preserveAspectRatio="none" />
      <image href="/art/hub-b.jpg" x={1260} y={0} width={1260} height={540} preserveAspectRatio="none" />

      {/* LJR Studios: on-air light */}
      <g>
        <rect x={120} y={140} width={84} height={22} rx={4} fill="#1f2937" stroke={INK} strokeWidth={3} />
        <text className="blink" x={162} y={157} textAnchor="middle" fontSize={18} fill="#ef4444" style={BEBAS}>ON AIR</text>
      </g>

      {/* Stadium: leader banner on the arch, fireworks for hot streaks */}
      {L.effects.fireworks &&
        [
          [430, 95, "#fbbf24", "0s"],
          [570, 70, "#f472b6", "0.7s"],
          [500, 125, "#60a5fa", "1.4s"],
        ].map(([x, y, c, d]) => (
          <g key={`${x}`} className="burst" style={{ animationDelay: d as string, transformOrigin: `${x}px ${y}px`, transformBox: "view-box" }}>
            {Array.from({ length: 10 }, (_, i) => {
              const a = (i / 10) * Math.PI * 2;
              return <line key={i} x1={x as number} y1={y as number} x2={(x as number) + Math.cos(a) * 26} y2={(y as number) + Math.sin(a) * 26} stroke={c as string} strokeWidth={4} strokeLinecap="round" />;
            })}
          </g>
        ))}
      <g className="bob">
        <line x1={420} y1={140} x2={420} y2={150} stroke={INK} strokeWidth={3} />
        <line x1={570} y1={140} x2={570} y2={150} stroke={INK} strokeWidth={3} />
        <rect x={392} y={148} width={206} height={34} fill="#facc15" stroke={INK} strokeWidth={4} />
        <text x={495} y={173} textAnchor="middle" fontSize={fit(leaderTxt, 194, 24)} fill={INK} style={BEBAS}>{leaderTxt}</text>
      </g>

      {/* Stadium gate: protest signs about the last-place team (on the pillars, and one zip-tied over the gate) */}
      <ProtestSign x={350} y={232} rot={-6} lines={[`FIRE`, W.manager]} />
      <ProtestSign x={495} y={292} rot={3} lines={[rec(W), W.streak < 0 ? `${-W.streak} STRAIGHT L's` : "DEAD LAST"]} delay="-0.2s" />
      <ProtestSign x={641} y={236} rot={5} lines={["SELL", "THE TEAM"]} delay="-0.35s" />

      {/* Locker Room wall: waiver-wire frequent flyer poster */}
      <g transform="rotate(3 862 330)">
        <rect x={818} y={290} width={90} height={84} fill="#fef3c7" stroke={INK} strokeWidth={3} />
        <text x={863} y={308} textAnchor="middle" fontSize={13} fill="#b91c1c" style={BEBAS}>{M.moves ? "REVOLVING DOOR" : "WANTED"}</text>
        <text x={863} y={333} textAnchor="middle" fontSize={fit(M.manager, 82, 20)} fill={INK} style={BEBAS}>{M.moves ? M.manager : "ANY MOVE"}</text>
        <text x={863} y={354} textAnchor="middle" fontSize={15} fill={INK} style={BEBAS}>{M.moves ? `${M.moves} MOVES / 7 DAYS` : "AT ALL. ANYONE."}</text>
        <text x={863} y={368} textAnchor="middle" fontSize={10} fill="#78350f" style={BEBAS}>{M.moves ? "EMPLOYEE OF THE WEEK" : "REWARD: RESPECT"}</text>
      </g>

      {/* League Office frieze */}
      <text x={1097} y={137} textAnchor="middle" fontSize={15} fill="#57534e" letterSpacing={2} style={BEBAS}>OFFICE OF THE COMMISSIONER</text>

      {/* Followed team spotlight */}
      <polygon points={`${FOLLOW_X - 24},0 ${FOLLOW_X + 24},0 ${FOLLOW_X + 95},${FLOOR + 8} ${FOLLOW_X - 95},${FLOOR + 8}`} fill="#fde68a" opacity={0.16} />
      <ellipse cx={FOLLOW_X} cy={FLOOR + 2} rx={95} ry={16} fill="#fde68a" opacity={0.35} />
      <g className="bob">
        <rect x={FOLLOW_X - 100} y={150} width={200} height={26} rx={13} fill="#fde047" stroke={INK} strokeWidth={3} />
        <text x={FOLLOW_X} y={170} textAnchor="middle" fontSize={fit(`FOLLOWING: ${F.name}`, 186, 19)} fill={INK} style={BEBAS}>{`FOLLOWING: ${F.name}`}</text>
      </g>

      {/* Seam cover: LJN live van with a mast holding the news ticker */}
      <NewsVan latest={latestMgr} ticker={ticker} tickW={tickW} />

      {/* Waiver Wire bar: chalkboard sandwich sign */}
      <g>
        <line x1={1398} y1={408} x2={1408} y2={336} stroke={INK} strokeWidth={4} />
        <line x1={1460} y1={408} x2={1450} y2={336} stroke={INK} strokeWidth={4} />
        <rect x={1392} y={330} width={74} height={66} rx={3} fill="#1f2937" stroke="#7c2d12" strokeWidth={5} />
        <text x={1429} y={347} textAnchor="middle" fontSize={13} fill="#fbbf24" style={BEBAS}>TONIGHT</text>
        <text x={1429} y={362} textAnchor="middle" fontSize={fit(`${C.manager} DRINKS FREE`, 66, 11)} fill="#f8fafc" style={BEBAS}>{`${C.manager} DRINKS FREE`}</text>
        <text x={1429} y={374} textAnchor="middle" fontSize={9} fill="#cbd5e1" style={BEBAS}>(OUT OF PITY)</text>
        <text x={1429} y={388} textAnchor="middle" fontSize={fit(`${L.manager} PAYS 2X`, 66, 11)} fill="#f8fafc" style={BEBAS}>{`${L.manager} PAYS 2X`}</text>
      </g>

      {/* Press hall banner */}
      {latestMgr && (
        <g>
          <rect x={1592} y={208} width={272} height={24} fill="#b91c1c" stroke={INK} strokeWidth={3} />
          <text x={1728} y={226} textAnchor="middle" fontSize={fit(`TODAY: ${latestMgr} FACES THE PRESS`, 260, 18)} fill="#fff" style={BEBAS}>{`TODAY: ${latestMgr} FACES THE PRESS`}</text>
        </g>
      )}

      {/* Owner's Suite VIP list */}
      <g transform="rotate(-2 2150 280)">
        <rect x={2108} y={250} width={92} height={56} rx={4} fill="#fde68a" stroke="#854d0e" strokeWidth={4} />
        <text x={2154} y={266} textAnchor="middle" fontSize={12} fill="#854d0e" style={BEBAS}>VIP LIST · BANNED</text>
        <text x={2154} y={285} textAnchor="middle" fontSize={fit(U.manager, 84, 17)} fill={INK} style={BEBAS}>{U.manager}</text>
        <text x={2154} y={300} textAnchor="middle" fontSize={11} fill="#b91c1c" style={BEBAS}>{`APPROVAL ${U.approval}%`}</text>
      </g>

      {/* Moving truck for anyone on a 4+ game losing streak */}
      {truck && <MovingTruck t={truck} others={s.truck.slice(1)} />}
    </>
  );
}

function ProtestSign({ x, y, rot, lines, delay = "0s" }: { x: number; y: number; rot: number; lines: string[]; delay?: string }) {
  return (
    <g transform={`rotate(${rot} ${x} ${y})`}>
      <g className="bobsign" style={{ animationDelay: delay }}>
        <rect x={x - 38} y={y - 22} width={76} height={44} fill="#f8fafc" stroke={INK} strokeWidth={3} />
        {lines.map((l, i) => (
          <text key={i} x={x} y={y - 4 + i * 18} textAnchor="middle" fontSize={fit(l, 68, 17)} fill="#b91c1c" style={BEBAS}>{l}</text>
        ))}
      </g>
    </g>
  );
}

function NewsVan({ latest, ticker, tickW }: { latest?: string; ticker: string; tickW: number }) {
  return (
    <g>
      {/* mast */}
      <rect x={1251} y={0} width={18} height={340} fill="#94a3b8" stroke={INK} strokeWidth={3} />
      {[90, 170, 250].map((y) => (
        <rect key={y} x={1248} y={y} width={24} height={8} fill="#64748b" stroke={INK} strokeWidth={2} />
      ))}
      {/* ticker board */}
      <rect x={1108} y={44} width={304} height={58} rx={6} fill="#111827" stroke={INK} strokeWidth={5} />
      <rect x={1108} y={44} width={304} height={14} rx={4} fill="#b91c1c" stroke={INK} strokeWidth={3} />
      <text x={1260} y={55.5} textAnchor="middle" fontSize={12} fill="#fff" letterSpacing={2} style={BEBAS}>LJN NEWS TICKER · LIVE</text>
      <clipPath id="hub-ticker-clip">
        <rect x={1116} y={60} width={288} height={38} />
      </clipPath>
      <g clipPath="url(#hub-ticker-clip)">
        <g>
          <animateTransform attributeName="transform" type="translate" from="0 0" to={`${-tickW} 0`} dur={`${Math.round(tickW / 65)}s`} repeatCount="indefinite" />
          {[0, tickW].map((dx) => (
            <text key={dx} x={1120 + dx} y={88} fontSize={22} fill="#fbbf24" textLength={tickW} lengthAdjust="spacingAndGlyphs" style={BEBAS}>
              {ticker}
            </text>
          ))}
        </g>
      </g>
      {/* dish */}
      <g transform="translate(1200 318)">
        <ellipse cx={0} cy={0} rx={22} ry={10} fill="#e2e8f0" stroke={INK} strokeWidth={3} transform="rotate(-25)" />
        <line x1={0} y1={0} x2={0} y2={14} stroke={INK} strokeWidth={3} />
      </g>
      {/* body */}
      <rect x={1148} y={330} width={186} height={108} rx={8} fill="#f8fafc" stroke={INK} strokeWidth={4} />
      <path d="M1334 362 h26 q14 0 18 18 l6 30 v28 h-50 z" fill="#f8fafc" stroke={INK} strokeWidth={4} />
      <path d="M1340 368 h18 q8 0 11 12 l4 18 h-33 z" fill="#93c5fd" stroke={INK} strokeWidth={3} />
      <rect x={1148} y={392} width={236} height={16} fill="#b91c1c" stroke={INK} strokeWidth={3} />
      <text x={1240} y={372} textAnchor="middle" fontSize={34} fill="#b91c1c" style={BEBAS}>LJN</text>
      <text x={1240} y={388} textAnchor="middle" fontSize={12} fill={INK} style={BEBAS}>EYEWITNESS FANTASY NEWS</text>
      <text x={1240} y={405} textAnchor="middle" fontSize={11} fill="#fff" style={BEBAS}>{latest ? `NOW COVERING: ${latest}`.slice(0, 40) : "NOW COVERING: NOTHING"}</text>
      <circle className="blink" cx={1162} cy={340} r={5} fill="#ef4444" stroke={INK} strokeWidth={2} />
      {[1188, 1340].map((x) => (
        <g key={x}>
          <circle cx={x} cy={440} r={19} fill="#1f2937" stroke={INK} strokeWidth={4} />
          <circle cx={x} cy={440} r={7} fill="#9ca3af" />
        </g>
      ))}
    </g>
  );
}

function MovingTruck({ t, others }: { t: Team; others: Team[] }) {
  const x = 2150;
  return (
    <g>
      {t.effects.fire && (
        <>
          {[0, 1, 2].map((i) => (
            <circle key={`s${i}`} className="smoke" style={{ animationDelay: `${-i * 1.1}s` }} cx={x + 40 + i * 30} cy={318} r={16} fill="#475569" />
          ))}
          {[0, 1, 2, 3].map((i) => (
            <path key={`f${i}`} className="flame" style={{ animationDelay: `${-i * 0.13}s` }} d={`M${x + 20 + i * 28} 336 q-12 -22 6 -44 q2 16 12 20 q6 -12 4 -24 q18 22 4 48 z`} fill={i % 2 ? "#f97316" : "#facc15"} stroke={INK} strokeWidth={2} />
          ))}
        </>
      )}
      <rect x={x} y={332} width={132} height={106} rx={4} fill="#f1f5f9" stroke={INK} strokeWidth={4} />
      <rect x={x} y={332} width={132} height={22} fill="#ea580c" stroke={INK} strokeWidth={3} />
      <text x={x + 66} y={349} textAnchor="middle" fontSize={17} fill="#fff" style={BEBAS}>U-LOSE MOVING</text>
      <text x={x + 66} y={374} textAnchor="middle" fontSize={fit(t.manager, 120, 20)} fill={INK} style={BEBAS}>{t.manager}</text>
      <text x={x + 66} y={392} textAnchor="middle" fontSize={13} fill="#b91c1c" style={BEBAS}>{`${-t.streak} STRAIGHT L's · ONE WAY`}</text>
      <text x={x + 66} y={408} textAnchor="middle" fontSize={11} fill={INK} style={BEBAS}>
        {others.length ? `ALSO BOOKED: ${others.map((o) => o.manager).join(", ")}`.slice(0, 34) : "DESTINATION: ANYWHERE ELSE"}
      </text>
      <path d={`M${x + 132} 368 h30 q12 0 16 14 l6 22 v34 h-52 z`} fill="#ea580c" stroke={INK} strokeWidth={4} />
      <path d={`M${x + 138} 374 h20 q7 0 10 10 l3 14 h-33 z`} fill="#93c5fd" stroke={INK} strokeWidth={3} />
      {[x + 30, x + 160].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy={440} r={17} fill="#1f2937" stroke={INK} strokeWidth={4} />
          <circle cx={cx} cy={440} r={6} fill="#9ca3af" />
        </g>
      ))}
    </g>
  );
}
