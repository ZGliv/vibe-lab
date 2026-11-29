import { cast, gmLook, playerLook } from "../Character";
import type { Beat, Mood, NpcSpec, RoomCtx, RoomDef, Team } from "../types";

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

/** The scene lives in front of the studio, stadium gate and locker room (x 250-1060). */
const C_X = 300; // the "contagious" manager
const GUS_X = 430; // the fan
const F_X = 620; // the followed manager
const L_X = 840; // the big dog (league leader, or runner-up when you ARE the leader)
const DEB_X = 540;
const M_X = 720; // explore-mode home of the offstage waiver addict
/** Explore-mode extras, idle and far from the scene. */
const EXTRA_X = [1600, 2130, 2440];
const MAX_CAST = 8;

const BEBAS = { fontFamily: "var(--font-bebas), Impact, sans-serif" };
const INK = "#0f172a";

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

const rec = (t: Team) => `${t.wins}-${t.losses}`;
const id = (t: Team) => `gm-${t.rosterId}`;
/** Font size that keeps `text` inside `w` units (Bebas is roughly 0.42em per glyph). */
const fit = (text: string, w: number, max: number) =>
  Math.min(max, w / (Math.max(1, text.length) * 0.42));
const starterOf = (t: Team) =>
  t.players.find((p) => p.starter && p.pos !== "DEF" && p.pos !== "K")?.name;
const benchOf = (t: Team) =>
  t.players.find((p) => !p.starter && p.pos !== "DEF" && p.pos !== "K")?.name;

type Kind = "patient" | "hot" | "meh";

function street({ data, team: F }: RoomCtx) {
  const teams = data.teams;
  const byRank = [...teams].sort((a, b) => a.rank - b.rank);
  const byCold = [...teams].sort(
    (a, b) => a.streak - b.streak || b.rank - a.rank,
  );
  const coldest = byCold[0];

  const kind: Kind =
    F === coldest || F.streak <= -3
      ? "patient"
      : F.streak >= 3 || F.rank <= 3
        ? "hot"
        : "meh";
  /** The big dog: the leader, or the runner-up when the followed team is the leader. */
  const L = F === byRank[0] ? byRank[1] : byRank[0];
  /** The contagious one: whoever is losing hardest (last place if nobody is losing). */
  const C =
    kind === "patient"
      ? F
      : ((coldest.streak < 0 ? byCold : [...byRank].reverse()).find(
          (t) => t !== F && t !== L,
        ) ?? byRank[byRank.length - 1]);
  const cast3 = [F, L, C];
  const busy = [...teams].sort(
    (a, b) => b.moves - a.moves || a.rank - b.rank,
  )[0];
  /** The waiver addict, if anyone made 3+ moves this week. Enters from offstage unless already in the scene. */
  const M = busy.moves >= 3 ? busy : undefined;
  const mOnStage = !!M && cast3.includes(M);
  const storyOf = (t: Team) =>
    data.stories.find(
      (s) => s.rosterId === t.rosterId && (s.added.length || s.dropped.length),
    );

  /** One of the followed team's own starters, who shows up to trash his manager. */
  const P = F.players.find(
    (p) => p.starter && p.pos !== "DEF" && p.pos !== "K",
  );
  const named = new Set([F, L, C, ...(M ? [M] : [])]);
  const castSize = named.size + 1 + (kind === "hot" ? 0 : 1) + (P ? 1 : 0); // + Gus, Deb (not in the hot scene) and the player
  const extras = byRank
    .filter((t) => !named.has(t))
    .slice(0, Math.min(EXTRA_X.length, MAX_CAST - castSize));

  /**
   * Suffix on every NPC id. The engine keeps each NPC's position and state by id, so a new suffix per scene
   * makes a switch of followed team start the new scene clean instead of inheriting the old one's leftovers.
   */
  const sfx = `-${kind}${F.rosterId}`;
  return {
    data,
    teams,
    byRank,
    F,
    L,
    C,
    M,
    P,
    mOnStage,
    kind,
    storyOf,
    extras,
    sfx,
  };
}
type Street = ReturnType<typeof street>;

/** "11 straight losses" or, if they're somehow not losing, "dead last". */
const curse = (t: Team) =>
  t.streak < 0 ? `${-t.streak} straight losses` : "a last-place stink";

/* ------------------------------------------------------------------ */
/* Script                                                              */
/* ------------------------------------------------------------------ */

/** Waiver addict barges in to trade for the losing streak, naming the real player he just added. */
function tradeBeats(s: Street, to: number): Beat[] {
  const M = s.M;
  if (!M) return [];
  const st = s.storyOf(M);
  const bait = st?.added[0] ?? benchOf(M) ?? "my whole bench";
  const who = id(M);
  if (s.mOnStage)
    return [
      {
        who,
        do: "jump",
        text: `Wait. Can I trade for it? ${bait}, straight up, for the streak.`,
      },
      {
        who: "gus",
        text: `${M.moves} moves this week and now you're trading for a DISEASE?`,
      },
    ];
  return [
    {
      who,
      do: "enter",
      to,
      text: `Hold on! I'll take the streak! I'll give you ${bait} for it!`,
    },
    { who, do: "exit", text: `No? Fine. ${M.moves} moves this week, what's one more waiver claim?` },
  ];
}

/* The scene loops forever, so the last beat leads straight back into the first. */
function sceneScript(s: Street): Beat[] {
  const { F, L, C, P, kind } = s;
  const f = id(F);
  const l = id(L);
  const c = id(C);
  const place = L.rank === 1 ? "first place" : "second place";
  const benchIt = starterOf(L) ?? "my best player";

  if (kind === "patient") {
    // Premise: the followed manager's losing streak is treated like a contagious disease; all they want is one hug.
    return [
      {
        who: "deb",
        do: "enter",
        to: 520,
        text: `Update from Main Street: ${F.manager}'s ${curse(F)} may now be airborne.`,
      },
      {
        who: f,
        text: `It's not contagious. It's a rough patch. Who wants a hug?`,
      },
      { who: f, do: "walk", to: 390, text: `Gus! Buddy! Bring it in!` },
      {
        who: "gus",
        do: "run",
        to: 640,
        text: `DON'T. I had a dream about playoff tickets and I'm not losing it.`,
      },
      ...(P
        ? ([
            {
              who: "player",
              do: "enter",
              to: 250,
              text: `Coach, I'm on your roster. That's already too much contact.`,
            },
            {
              who: "player",
              do: "exit",
              text: `Trade me before it spreads to my fantasy value.`,
            },
          ] as Beat[])
        : []),
      {
        who: l,
        text: `Keep it over there, ${F.manager}. I'm protecting ${place}.`,
      },
      {
        who: f,
        do: "walk",
        to: 730,
        text: `Just a handshake. Like professionals.`,
      },
      {
        who: l,
        do: "fight",
        with: f,
        text: `Sorry. Self-defense. Doctor's orders.`,
      },
      ...tradeBeats(s, 440),
      {
        who: "gus",
        do: "walk",
        to: 660,
        text: `...Ah, hell. Get up, you sad bastard. Bring it in.`,
      },
      { who: f, do: "getup", text: `REALLY?` },
      { who: "gus", do: "fall", fx: "flash", pause: 600 },
      {
        who: "deb",
        do: "exit",
        text: `Patient two. I'm not standing anywhere near this.`,
      },
      { who: f, text: `...So. Anyone else want to grab a beer?`, pause: 800 },
    ];
  }

  if (kind === "hot") {
    // Premise: the hot followed manager is terrified of catching the worst team's losing streak, and catches it anyway.
    return [
      {
        who: "gus",
        text: `Act natural. ${C.manager} is here. Do NOT make eye contact.`,
      },
      { who: c, do: "cheer", text: `Street party! Who's up for a group hug?` },
      {
        who: f,
        text: `I'm on a heater. Nobody with ${curse(C)} comes within ten feet of me.`,
      },
      { who: c, do: "walk", to: GUS_X - 20, text: `Gus! My guy!` },
      { who: "gus", do: "run", to: 510, text: `IT'S MOVING TOWARD US.` },
      { who: l, text: `Relax, idiots. Losing isn't contagious.` },
      {
        who: c,
        do: "walk",
        to: L_X - 90,
        text: `Thank you, ${L.manager}! Finally someone gets it!`,
      },
      {
        who: l,
        do: "shake",
        text: `...Why do I suddenly want to bench ${benchIt}?`,
      },
      {
        who: "gus",
        do: "jump",
        fx: "quake",
        text: `IT'S IN ${place.toUpperCase()}!`,
      },
      ...(P
        ? ([
            {
              who: "player",
              do: "enter",
              to: 400,
              text: `Coach, we're winning in SPITE of your lineups. Don't catch anything.`,
            },
          ] as Beat[])
        : []),
      ...tradeBeats(s, 280),
      {
        who: f,
        do: "cheer",
        text: `Ha! I'm the healthiest team on the street!`,
      },
      { who: c, do: "walk", to: F_X + 80, text: `Congrats, buddy. Come here.` },
      {
        who: f,
        do: "fight",
        with: c,
        text: `STAY BACK! I'M ALLERGIC TO LOSING!`,
      },
      ...(P
        ? ([
            {
              who: "player",
              do: "exit",
              text: `Coach. You just touched it. With your whole body.`,
            },
          ] as Beat[])
        : []),
      { who: f, do: "fall", fx: "flash", pause: 500 },
      { who: c, do: "getup", text: `...Party's still on, though?`, pause: 800 },
    ];
  }

  // Premise: everyone panics about catching the worst team's streak, but the followed manager is too mediocre to catch anything.
  return [
    {
      who: "gus",
      text: `Heads up, ${C.manager} is here with ${curse(C)}. Nobody breathe.`,
    },
    { who: c, do: "walk", to: GUS_X - 20, text: `Gus! Hug it out?` },
    { who: "gus", do: "run", to: 980, text: `GET AWAY FROM ME, PATIENT ZERO.` },
    {
      who: f,
      text: `Relax. I'm ${rec(F)}. Nothing happens to me. Nothing has EVER happened to me.`,
    },
    { who: c, do: "walk", to: F_X - 90, text: `Then you won't mind a hug.` },
    { who: f, text: `See? Nothing. I'm immune.` },
    ...(P
      ? ([
          {
            who: "player",
            do: "enter",
            to: 730,
            text: `You're not immune, coach. There's just nothing in there to infect.`,
          },
          { who: "player", do: "exit" },
        ] as Beat[])
      : [
          {
            who: l,
            text: `You're not immune. There's just nothing in there to infect.`,
          } as Beat,
        ]),
    {
      who: l,
      do: "spin",
      text: `Anyway. ${place === "first place" ? "First place" : "Second place"}, baby.`,
    },
    {
      who: c,
      do: "walk",
      to: L_X - 90,
      text: `Congrats, ${L.manager}! Come here!`,
    },
    { who: l, do: "fall", fx: "flash", pause: 400 },
    {
      who: "deb",
      do: "enter",
      to: DEB_X,
      text: `Update: ${L.manager} is down. ${F.manager} is, as always, unaffected and irrelevant.`,
    },
    ...tradeBeats(s, 400),
    { who: f, do: "cheer", fx: "quake", text: `IRRELEVANT IS A SUPERPOWER!` },
    { who: "gus", text: `Nobody's looking at you, man.` },
    { who: f, do: "fight", with: "gus", text: `LOOK AT ME NOW, GUS.` },
    { who: l, do: "getup", text: `...Did I miss anything?` },
    { who: "deb", do: "exit", text: `Nothing. It's ${F.manager}.`, pause: 600 },
  ];
}

/* ------------------------------------------------------------------ */
/* Explore-mode lines                                                  */
/* ------------------------------------------------------------------ */

function moodOf(t: Team): Mood {
  if (t.streak <= -4) return "panic";
  if (t.streak <= -2) return "sad";
  if (t.streak >= 4) return "smug";
  if (t.streak >= 2) return "happy";
  return t.streak < 0 ? "angry" : "neutral";
}

function managerLines(t: Team, s: Street) {
  const above = s.byRank[t.rank - 2];
  const below = s.byRank[t.rank];
  const st = s.storyOf(t);
  const lines = [
    t.streak <= -3
      ? `Don't stand so close. Apparently ${curse(t)} is catching.`
      : t.streak >= 3
        ? `${t.streak} straight. I'm not saying I'm a genius. The standings are.`
        : `I'm ${rec(t)}. Not hot, not cold. Room-temperature tap water.`,
    above
      ? `${above.manager}, I'm right behind you. Check your mirrors, asshole.`
      : `First place. I'd say good game, but none of them were.`,
    below
      ? `${below.manager} keeps sniffing my bumper. I can hear the breathing.`
      : `Last place. Rock bottom has a basement and I live there.`,
  ];
  if (st)
    lines.push(
      st.added.length
        ? `Picked up ${st.added[0]}. Genius move. Check back never.`
        : `Cut ${st.dropped[0]}. Addition by subtraction, dumbasses.`,
    );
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
  spawnX: 575,
  charScale: 0.8,
  doors: DOORS.map((d) => ({ ...d })),

  blurb: (ctx) => {
    const s = street(ctx);
    return s.kind === "patient"
      ? `${s.F.manager} brings ${curse(s.F)} to the street party. Nobody will touch them.`
      : `${s.C.manager} brings ${curse(s.C)} to the street party. Everyone is terrified of catching it.`;
  },

  npcs: (ctx) => {
    const s = street(ctx);
    const { F, L, C, M } = s;
    const gm = (
      t: Team,
      x: number,
      facing: 1 | -1,
      extra: Partial<NpcSpec> = {},
    ): NpcSpec => ({
      id: id(t),
      name: t.manager,
      role: "GM",
      look: gmLook(t),
      x,
      facing,
      mood: moodOf(t),
      behavior: "idle",
      voice: "gm",
      lines: managerLines(t, s),
      ...extra,
    });

    const out: NpcSpec[] = [];
    out.push(gm(F, s.kind === "patient" ? C_X : F_X, 1));
    out.push(gm(L, L_X, -1, { mood: "smug" }));
    if (C !== F) out.push(gm(C, C_X, 1, { mood: "happy" }));
    if (M && !s.mOnStage)
      out.push(gm(M, M_X, -1, { offstage: true, mood: "panic" }));

    out.push({
      id: "gus",
      name: "Gus (Season Tickets)",
      look: cast("fan"),
      x: GUS_X,
      facing: 1,
      mood: "angry",
      behavior: "idle",
      voice: "fan",
      lines: [
        `I'm not saying ${C.manager}'s streak is contagious. I'm saying I washed my hands twice.`,
        `${F.manager}! ${rec(F)}! I bought season tickets for THIS?`,
        `${L.manager} walks down this street like they own it. They kinda do.`,
        `Same time next week. Bring your excuses, I'll bring my beer.`,
      ],
    });
    if (s.kind !== "hot")
      out.push({
        id: "deb",
        name: "Deb (Live)",
        look: cast("deb"),
        x: DEB_X,
        facing: 1,
        offstage: true,
        behavior: "idle",
        voice: "deb",
        lines: [`Deb, live on Main Street. Back to you.`],
      });

    if (s.P) {
      const p = s.P;
      out.push({
        id: "player",
        name: p.name,
        role: p.pos,
        look: playerLook(p, F),
        x: 250,
        facing: 1,
        offstage: true,
        behavior: "idle",
        voice: "player",
        lines: [
          `${F.manager} starts me every week and still manages to screw it up.`,
        ],
      });
    }

    s.extras.forEach((t, i) => out.push(gm(t, EXTRA_X[i], i % 2 ? 1 : -1)));
    return out.map((n) => ({ ...n, id: n.id + s.sfx }));
  },

  script: (ctx) => {
    const s = street(ctx);
    return sceneScript(s).map((b) => ({
      ...b,
      who: b.who + s.sfx,
      ...(b.with ? { with: b.with + s.sfx } : {}),
    }));
  },

  Background: (ctx) => <StreetBack {...ctx} />,
};

export default room;

/* ------------------------------------------------------------------ */
/* Overlays: leader banner, quarantine banner, moving truck            */
/* ------------------------------------------------------------------ */

function StreetBack(ctx: RoomCtx) {
  const s = street(ctx);
  const top = s.byRank[0];
  const sick = s.C;
  const leaderTxt = `#1 ${top.manager}`;
  const sickTxt = sick.manager;

  return (
    <>
      <image
        href="/art/hub-a.jpg"
        x={0}
        y={0}
        width={1261}
        height={540}
        preserveAspectRatio="none"
      />
      <image
        href="/art/hub-b.jpg"
        x={1260}
        y={0}
        width={1260}
        height={540}
        preserveAspectRatio="none"
      />

      {/* 1. Leader banner on the stadium arch */}
      <g className="bob">
        <line
          x1={420}
          y1={138}
          x2={420}
          y2={150}
          stroke={INK}
          strokeWidth={3}
        />
        <line
          x1={570}
          y1={138}
          x2={570}
          y2={150}
          stroke={INK}
          strokeWidth={3}
        />
        <rect
          x={384}
          y={146}
          width={222}
          height={44}
          fill="#facc15"
          stroke={INK}
          strokeWidth={4}
        />
        <text
          x={495}
          y={179}
          textAnchor="middle"
          fontSize={fit(leaderTxt, 206, 34)}
          fill={INK}
          style={BEBAS}
        >
          {leaderTxt}
        </text>
      </g>

      {/* 2. Quarantine banner over the studio window: who is "contagious" */}
      <g transform="rotate(-3 155 205)">
        <rect
          x={42}
          y={160}
          width={232}
          height={92}
          fill="#fde047"
          stroke={INK}
          strokeWidth={5}
        />
        <path
          d="M42 160 l20 0 l-20 20 z M274 252 l-20 0 l20 -20 z"
          fill={INK}
        />
        <text
          x={158}
          y={194}
          textAnchor="middle"
          fontSize={28}
          fill="#b91c1c"
          style={BEBAS}
        >
          QUARANTINE
        </text>
        <text
          x={158}
          y={236}
          textAnchor="middle"
          fontSize={fit(sickTxt, 210, 36)}
          fill={INK}
          style={BEBAS}
        >
          {sickTxt}
        </text>
      </g>

      {/* Seam cover: the LJN live van and its mast (x 1260) */}
      <NewsVan />

      {/* 3. Moving truck when the contagious manager has lost 4+ straight */}
      {sick.streak <= -4 && <MovingTruck t={sick} />}
    </>
  );
}

function NewsVan() {
  return (
    <g>
      <rect
        x={1251}
        y={-10}
        width={18}
        height={350}
        fill="#94a3b8"
        stroke={INK}
        strokeWidth={3}
      />
      {[60, 140, 220].map((y) => (
        <rect
          key={y}
          x={1248}
          y={y}
          width={24}
          height={8}
          fill="#64748b"
          stroke={INK}
          strokeWidth={2}
        />
      ))}
      <g transform="translate(1262 40)">
        <ellipse
          cx={0}
          cy={0}
          rx={34}
          ry={14}
          fill="#e2e8f0"
          stroke={INK}
          strokeWidth={4}
          transform="rotate(-20)"
        />
        <circle cx={0} cy={0} r={4} fill={INK} />
      </g>
      <rect
        x={1148}
        y={330}
        width={186}
        height={108}
        rx={8}
        fill="#f8fafc"
        stroke={INK}
        strokeWidth={4}
      />
      <path
        d="M1334 362 h26 q14 0 18 18 l6 30 v28 h-50 z"
        fill="#f8fafc"
        stroke={INK}
        strokeWidth={4}
      />
      <path
        d="M1340 368 h18 q8 0 11 12 l4 18 h-33 z"
        fill="#93c5fd"
        stroke={INK}
        strokeWidth={3}
      />
      <rect
        x={1148}
        y={394}
        width={236}
        height={14}
        fill="#b91c1c"
        stroke={INK}
        strokeWidth={3}
      />
      <text
        x={1240}
        y={378}
        textAnchor="middle"
        fontSize={40}
        fill="#b91c1c"
        style={BEBAS}
      >
        LJN
      </text>
      <circle
        className="blink"
        cx={1162}
        cy={340}
        r={5}
        fill="#ef4444"
        stroke={INK}
        strokeWidth={2}
      />
      {[1188, 1340].map((x) => (
        <g key={x}>
          <circle
            cx={x}
            cy={440}
            r={19}
            fill="#1f2937"
            stroke={INK}
            strokeWidth={4}
          />
          <circle cx={x} cy={440} r={7} fill="#9ca3af" />
        </g>
      ))}
    </g>
  );
}

/** Parked between the locker room and the league office steps (x 905-1060). */
function MovingTruck({ t }: { t: Team }) {
  const x = 905;
  return (
    <g>
      <rect
        x={x}
        y={300}
        width={112}
        height={138}
        rx={4}
        fill="#f1f5f9"
        stroke={INK}
        strokeWidth={4}
      />
      <rect
        x={x}
        y={300}
        width={112}
        height={30}
        fill="#ea580c"
        stroke={INK}
        strokeWidth={3}
      />
      <text
        x={x + 56}
        y={324}
        textAnchor="middle"
        fontSize={24}
        fill="#fff"
        style={BEBAS}
      >
        U-LOSE
      </text>
      <text
        x={x + 56}
        y={358}
        textAnchor="middle"
        fontSize={fit(t.manager, 102, 26)}
        fill={INK}
        style={BEBAS}
      >
        {t.manager}
      </text>
      <text
        x={x + 56}
        y={386}
        textAnchor="middle"
        fontSize={22}
        fill="#b91c1c"
        style={BEBAS}
      >
        ONE WAY
      </text>
      <path
        d={`M${x + 112} 360 h22 q10 0 13 12 l5 20 v46 h-40 z`}
        fill="#ea580c"
        stroke={INK}
        strokeWidth={4}
      />
      <path
        d={`M${x + 116} 366 h16 q6 0 8 8 l3 14 h-27 z`}
        fill="#93c5fd"
        stroke={INK}
        strokeWidth={3}
      />
      {[x + 26, x + 128].map((cx) => (
        <g key={cx}>
          <circle
            cx={cx}
            cy={440}
            r={16}
            fill="#1f2937"
            stroke={INK}
            strokeWidth={4}
          />
          <circle cx={cx} cy={440} r={6} fill="#9ca3af" />
        </g>
      ))}
    </g>
  );
}
