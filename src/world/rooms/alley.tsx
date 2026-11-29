import { cast, gmLook, playerLook } from "../Character";
import type { Beat, Mood, NpcSpec, Player, RoomCtx, RoomDef, Story, Team } from "../types";

/* ------------------------------------------------------------------ */
/* Data: the real league decides what deal is going down back here.   */
/* ------------------------------------------------------------------ */

const BEBAS = { fontFamily: "var(--font-bebas), Impact, sans-serif" };
const INK = "#0f172a";
const AGENT = "Marty Vig";
const OWNER_A = "Cornelius Pembrook III";
const OWNER_B = "Augustus Vandergelt";


/** The shady deal at the centre of the scene, picked from the real wire in this order. */
type Deal =
  | { kind: "trade"; dealer: Team; other: string }
  | { kind: "flip"; dealer: Team; player: string; gap: string }
  | { kind: "ghost"; dealer: Team; player: string }
  | { kind: "churn"; dealer: Team }
  | { kind: "record"; dealer: Team };

function findDeal(stories: Story[], teams: Team[], leader: Team): Deal {
  const byId = new Map(teams.map((t) => [t.rosterId, t]));
  const trade = stories.find((s) => s.kind === "trade" && byId.has(s.rosterId));
  if (trade) {
    const other = /and (.+?) agree to a trade/.exec(trade.headline)?.[1] ?? "somebody";
    return { kind: "trade", dealer: byId.get(trade.rosterId)!, other };
  }
  // Signed and cut by the same team: the dropped player shows up as an add in an older story.
  for (let i = 0; i < stories.length; i++) {
    const s = stories[i];
    const dealer = byId.get(s.rosterId);
    const p = s.dropped.find((d) => stories.slice(i + 1).some((o) => o.rosterId === s.rosterId && o.added.includes(d)));
    if (dealer && p) {
      const g = /(\d+ minutes|an hour|\d+ hours) after signing him/i.exec(s.headline)?.[1];
      return { kind: "flip", dealer, player: p, gap: g ? `${g} later` : "the same week" };
    }
  }
  const ghost = stories.find((s) => s.dropped.length && !s.added.length && byId.has(s.rosterId));
  if (ghost) return { kind: "ghost", dealer: byId.get(ghost.rosterId)!, player: ghost.dropped[0] };
  const busiest = [...teams].sort((a, b) => b.moves - a.moves || a.rosterId - b.rosterId)[0];
  if (busiest && busiest.moves >= 2) return { kind: "churn", dealer: busiest };
  return { kind: "record", dealer: leader };
}

function analyse({ data, team }: RoomCtx) {
  const byRank = [...data.teams].sort((a, b) => a.rank - b.rank);
  const leader = byRank[0];
  const bottom = byRank[byRank.length - 1];
  const hated = [...data.teams].sort((a, b) => a.approval - b.approval || a.rosterId - b.rosterId)[0];
  const mine = data.stories.filter((s) => s.rosterId === team.rosterId);
  const variant: "collapse" | "roll" | "mid" = team.streak <= -3 ? "collapse" : team.streak >= 3 ? "roll" : "mid";
  const deal = findDeal(data.stories, data.teams, leader);
  return { leader, bottom, hated, mine, variant, deal };
}

/** A real player on the followed team who has opinions about his manager. Starters first. */
function snitchOf(team: Team): Player | undefined {
  const pool = team.players.filter((p) => p.pos !== "DEF" && p.pos !== "K");
  const starters = pool.filter((p) => p.starter);
  const list = starters.length ? starters : pool;
  return list.length ? list[(team.rosterId * 3) % list.length] : undefined;
}

/** How Marty tells the story of the deal he "really" brokered back here. */
function phoneLine(d: Deal, leader: Team) {
  switch (d.kind) {
    case "trade":
      return `${d.dealer.manager} and ${d.other} signed that trade on this dumpster. I notarised it with ketchup.`;
    case "flip":
      return `${d.dealer.manager} signed ${d.player}, cut him ${d.gap}. Both my idea. Billed twice.`;
    case "ghost":
      return `${d.dealer.manager} cut ${d.player} and signed NOBODY. That's not a move, that's a hit. My hit.`;
    case "churn":
      return `${d.dealer.manager} made ${d.dealer.moves} moves this week. Every one out of my trunk. Cash only.`;
    case "record":
      return `Nobody goes ${leader.wins}-${leader.losses} clean, sweetheart. ${leader.manager} goes through me.`;
  }
}

/** What the deal is, as a package Marty sells to the next sucker. */
function package_(d: Deal) {
  switch (d.kind) {
    case "trade":
      return "One napkin, two signatures, zero witnesses";
    case "flip":
      return "Sign a guy, gut him by breakfast";
    case "ghost":
      return "Cut a guy, sign nobody, look mysterious";
    case "churn":
      return "A revolving door and no plan";
    case "record":
      return "A schedule full of corpses";
  }
}

/* Staging (floor x). Mascot and security never leave; everybody else enters and goes.
   Deal zone: agent 720, manager 940, player 1060. Scandal zone: owners 330/460 by the bar door. */
const X = { mascot: 170, security: 565, agent: 720, gm: 940, player: 1070, ref: 450, ownerA: 320, ownerB: 455 };

/* ------------------------------------------------------------------ */
/* Cast                                                                */
/* ------------------------------------------------------------------ */

function npcs(ctx: RoomCtx): NpcSpec[] {
  const { team } = ctx;
  const { variant, deal, leader, bottom, hated } = analyse(ctx);
  const snitch = snitchOf(team);
  const gmMood: Mood = variant === "collapse" ? "panic" : variant === "roll" ? "smug" : "neutral";

  const list: NpcSpec[] = [
    {
      id: "mascot",
      name: "Barkley",
      role: "Mascot, on break since 2019",
      look: cast("mascot"),
      x: X.mascot,
      mood: "sad",
      behavior: "idle",
      voice: "janitor",
      lines: [
        "Every rotten move in this league gets made in this alley. I've seen them all through the mouth hole.",
        `${hated.manager} came back here last week and cried into my fur. Paid me in Funyuns.`,
        "I'm not on a smoke break. I just live here now.",
        `${bottom.name} asked me to be their mascot too. I said I have standards. I'm a dog in a dumpster.`,
      ],
    },
    {
      id: "security",
      name: "Tiny",
      role: "Door security",
      look: cast("security"),
      x: X.security,
      scale: 1.05,
      facing: 1,
      mood: "neutral",
      behavior: "idle",
      voice: "bartender",
      lines: ["...", "No deals in the alley.", "Ten percent.", "I don't see deals. I see percentages."],
    },
    {
      id: "agent",
      name: AGENT,
      role: "Agent, fixer, notary",
      look: cast("agent"),
      x: X.agent,
      facing: 1,
      mood: "smug",
      behavior: "idle",
      voice: "reporter",
      lines: [
        phoneLine(deal, leader),
        `${package_(deal)}. Ask ${deal.dealer.manager}. Actually don't, he'll deny it.`,
        `${leader.manager}'s record? Natural talent. And envelopes.`,
        "Kid, I don't do refunds. The cut IS the refund.",
      ],
    },
    {
      id: "gm",
      name: team.manager,
      role: `${team.name} GM, sneaking`,
      look: gmLook(team),
      x: X.gm,
      offstage: true,
      facing: -1,
      mood: gmMood,
      behavior: "idle",
      voice: "gm",
      lines: ["I was never here.", "This is a normal alley to be in.", `I'm the GM of ${team.name} and I'm here for... the cat.`],
    },
    {
      id: "ref",
      name: "Gary the Ref",
      role: "Officiating, allegedly",
      look: cast("ref"),
      x: X.ref,
      offstage: true,
      facing: 1,
      mood: "panic",
      behavior: "idle",
      voice: "reporter",
      lines: ["I'm not here for an envelope. I'm here for... air.", `Nobody goes ${leader.wins}-${leader.losses} without help. Not that I'd know.`, "Please don't tell the commissioner. He takes a cut."],
    },
    {
      id: "ownerA",
      name: OWNER_A,
      role: "Billionaire owner",
      look: cast("owner"),
      x: X.ownerA,
      offstage: true,
      scale: 0.8,
      facing: 1,
      mood: "smug",
      behavior: "idle",
      voice: "owner",
      lines: ["We were negotiating.", "My hat came off for unrelated reasons.", "Augustus drives a hard bargain. Hard."],
    },
    {
      id: "ownerB",
      name: OWNER_B,
      role: "Billionaire owner",
      look: cast("owner"),
      x: X.ownerB,
      offstage: true,
      scale: 0.8,
      facing: -1,
      mood: "happy",
      behavior: "idle",
      voice: "owner",
      lines: ["Negotiating. Vigorously.", "I traded away Delaware. No regrets.", "Don't look behind the dumpster."],
    },
  ];

  if (snitch) {
    list.push({
      id: "player",
      name: snitch.name,
      role: `${team.name}, ${snitch.pos}`,
      look: playerLook(snitch, team),
      x: X.player,
      offstage: true,
      facing: -1,
      mood: "angry",
      behavior: "idle",
      voice: "player",
      lines: [
        `${team.manager} sets lineups like he's allergic to points.`,
        snitch.starter ? "He starts me, then blames me. Pick one." : "I've been on his bench so long I have a parking spot.",
        "Whatever he's buying back here, it's to replace me.",
      ],
    });
  }
  return list;
}

/* ------------------------------------------------------------------ */
/* The scene                                                           */
/* ------------------------------------------------------------------ */

function script(ctx: RoomCtx): Beat[] {
  const { team } = ctx;
  const { variant, deal, leader, bottom, mine } = analyse(ctx);
  const snitch = snitchOf(team);
  const isLeader = leader.rosterId === team.rosterId;
  const isBottom = bottom.rosterId === team.rosterId;
  const me = team.manager;

  // The want: why this manager is sneaking into an alley at 2 a.m.
  //   collapse: desperate, buying a miracle in small bills.
  //   roll: already winning and still wants to cheat; greed as a disease.
  //   mid: so aggressively average he'd rather be crooked than beige.
  const want =
    variant === "collapse"
      ? `Marty. I need a miracle. Untraceable. Small bills.`
      : variant === "roll"
        ? isLeader
          ? `First place isn't enough, Marty. I want them to HATE me.`
          : `I've won ${team.streak} straight and I still want to cheat. Is that a disease?`
        : `I'm the beige paint of this league, Marty. Make me dangerous.`;

  // The pitch: Marty sells the exact same dirty move he "really" brokered for someone else.
  const offer =
    deal.dealer.rosterId === team.rosterId && deal.kind !== "record"
      ? `Again? You were just here last week. Bring back my ketchup.`
      : mine.length >= 3
        ? `You've already made ${mine.length} moves out of my trunk this week. ${mine[0].added[0] ?? "That last one"}? Mine.`
        : `Same package ${deal.dealer.manager} got. ${package_(deal)}. Nobody asks.`;

  // The snitch: his own player catches him shopping and takes the trash talk physical.
  const punch =
    variant === "collapse"
      ? team.streak <= -5
        ? `${-team.streak} straight losses and you're SHOPPING? Shop for a brain.`
        : `We're sinking and you're shopping. Shop for a brain, ${me}.`
      : variant === "roll"
        ? `We win IN SPITE of you. Say it. SAY IT.`
        : `That's the most decisive thing you've done all season.`;
  const leave = snitch?.starter ? `Now start me again, coward.` : `Back to your bench. At least it's honest.`;

  const beats: Beat[] = [
    // The game: everything rotten in this league is "really" done in this alley, and it all goes wrong.
    { who: "agent", text: phoneLine(deal, leader) },
    { who: "gm", do: "enter", to: X.gm, text: want },
    { who: "agent", text: offer },
  ];

  if (snitch) {
    beats.push(
      { who: "player", do: "enter", to: X.player, text: `You're shopping for my replacement? Behind a BAR? Next to a CAT?` },
      { who: "player", do: "fight", with: "gm", text: punch },
      { who: "player", do: "exit", text: leave },
    );
  } else {
    beats.push({ who: "gm", do: "fall", text: "I'm fine. I'm lying down on purpose. It's a strategy." });
  }

  beats.push(
    // The bribe: the ref collects for the leader's suspiciously good record, and takes a shot on the way out.
    {
      who: "ref",
      do: "enter",
      to: X.ref,
      text: isLeader ? `Marty, my envelope. Oh. Hi, ${me}. I've never met you.` : `Marty, my envelope. Nobody goes ${leader.wins}-${leader.losses} without help.`,
    },
    {
      who: "ref",
      do: "exit",
      text: isBottom ? `Gotta go ref YOUR game. No envelope on earth fixes that.` : `Gotta go ref ${bottom.manager}. No envelope on earth fixes that.`,
    },
    // The turn: two ancient owners crash out from behind the dumpster, "negotiating".
    { who: "ownerA", do: "enter", to: X.ownerA, fx: "quake", text: "NOBODY saw anything. We were negotiating." },
    { who: "ownerB", do: "enter", to: X.ownerB, text: "Vigorously. Behind the dumpster. Twice." },
    { who: "mascot", do: "shake", text: "I saw it all. This head has no eyeholes and I STILL saw it all." },
    { who: "ownerA", text: "Per our talks, Augustus sends me his whole roster, his picks and Delaware." },
    { who: "ownerB", do: "exit", text: "For one firm handshake. Best deal I ever made." },
    { who: "gm", do: "getup", text: "Wait. Can I get THAT deal?" },
    { who: "ownerA", do: "exit", text: "No." },
    // The button: the silent guard finally enforces the sign... for a price.
    { who: "security", do: "fight", with: "gm", text: "No deals in my alley." },
    { who: "security", do: "walk", to: X.security, text: "...without my ten percent.", pause: 600 },
  );
  return beats;
}

/* ------------------------------------------------------------------ */
/* Overlays: the ignored sign, the followed team's losses on the door, */
/* and the league's most hated manager on a wanted poster.            */
/* ------------------------------------------------------------------ */

function Tally({ n, x, y }: { n: number; x: number; y: number }) {
  const shown = Math.min(n, 20);
  const marks = [];
  for (let i = 0; i < shown; i++) {
    const g = Math.floor(i / 5);
    const k = i % 5;
    const gx = x + (g % 2) * 56;
    const gy = y + Math.floor(g / 2) * 40;
    marks.push(
      k < 4 ? (
        <line key={i} x1={gx + k * 10} y1={gy} x2={gx + k * 10 + 2} y2={gy + 30} stroke="#f8fafc" strokeWidth={4} strokeLinecap="round" opacity={0.85} />
      ) : (
        <line key={i} x1={gx - 4} y1={gy + 26} x2={gx + 38} y2={gy + 4} stroke="#f8fafc" strokeWidth={4} strokeLinecap="round" opacity={0.85} />
      ),
    );
  }
  return <g>{marks}</g>;
}

function Background({ data, team }: RoomCtx) {
  const { hated } = analyse({ data, team });
  const name = team.manager.toUpperCase();
  const posterName = hated.manager.toUpperCase();
  return (
    <g>
      <image href="/art/alley.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />

      {/* Hero: the sign everybody ignores, hanging by one bolt right above the guard. */}
      <g transform="translate(492 150)">
        <g className="wobble">
          <rect x={0} y={0} width={150} height={78} rx={6} fill="#f8fafc" stroke={INK} strokeWidth={5} />
          <rect x={6} y={6} width={138} height={66} rx={3} fill="none" stroke="#dc2626" strokeWidth={3} />
          <text x={75} y={35} textAnchor="middle" fontSize={30} fill="#dc2626" style={BEBAS}>NO DEALS</text>
          <text x={75} y={64} textAnchor="middle" fontSize={26} fill={INK} style={BEBAS}>IN ALLEY</text>
          <path d="M18 54 Q60 30 132 24" stroke="#facc15" strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.9} />
          <circle cx={10} cy={10} r={4} fill="#64748b" stroke={INK} strokeWidth={2} />
        </g>
      </g>

      {/* Chalk tallies of the followed team's losses, scrawled on the bar's back door. */}
      <g>
        <text
          x={415}
          y={268}
          textAnchor="middle"
          fontSize={24}
          fill="#f8fafc"
          opacity={0.9}
          style={BEBAS}
          {...(name.length > 11 ? { textLength: 112, lengthAdjust: "spacingAndGlyphs" as const } : {})}
        >
          {name} L&apos;S
        </text>
        <Tally n={team.losses} x={362} y={278} />
      </g>

      {/* Wanted poster on the fence: the league's least-approved manager. */}
      <g transform="translate(1130 168) rotate(3)">
        <rect x={0} y={0} width={110} height={138} fill="#f5e6c4" stroke={INK} strokeWidth={4} />
        <text x={55} y={30} textAnchor="middle" fontSize={30} fill="#7c2d12" style={BEBAS}>WANTED</text>
        <clipPath id="alley-wanted">
          <circle cx={55} cy={72} r={28} />
        </clipPath>
        <circle cx={55} cy={72} r={28} fill="#e5e7eb" />
        {hated.avatar && <image href={hated.avatar} x={27} y={44} width={56} height={56} clipPath="url(#alley-wanted)" preserveAspectRatio="xMidYMid slice" />}
        <circle cx={55} cy={72} r={28} fill="none" stroke={INK} strokeWidth={3} />
        <text
          x={55}
          y={126}
          textAnchor="middle"
          fontSize={22}
          fill={INK}
          style={BEBAS}
          {...(posterName.length > 9 ? { textLength: 98, lengthAdjust: "spacingAndGlyphs" as const } : {})}
        >
          {posterName}
        </text>
        <circle cx={55} cy={6} r={4} fill="#94a3b8" stroke={INK} strokeWidth={2} />
      </g>
    </g>
  );
}

const room: RoomDef = {
  id: "alley",
  name: "The Back Alley",
  width: 1260,
  floorY: 472,
  spawnX: 640,
  charScale: 0.85,
  doors: [
    { x: 415, to: "bar", label: "The Waiver Wire" },
    { x: 1180, to: "hub", label: "Main Street" },
  ],
  blurb: (ctx) => {
    const { deal } = analyse(ctx);
    return `${AGENT} is bragging about the ${deal.dealer.manager} deal. ${ctx.team.manager} was seen sneaking in.`;
  },
  npcs,
  script,
  Background,
};

export default room;
