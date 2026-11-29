import "./locker.css";
import { cast, gmLook, playerLook } from "../Character";
import type { Mood, NpcSpec, Player, RoomCtx, RoomDef, Team } from "../types";

/* ---------- layout (room units; backdrop pixels x 0.7031) ---------- */

const FLOOR = 500;
/** Centres of the eight locker stalls. */
const STALLS = [284, 384, 484, 584, 683, 781, 880, 979];
const SIGN = { fontFamily: "var(--font-bebas), Impact, sans-serif" } as const;
const MARKER = { fontFamily: "'Marker Felt', 'Comic Sans MS', 'Chalkboard SE', cursive" } as const;
const INK = "#0f172a";

/* ---------- facts pulled from the real league data ---------- */

type Drop = { name: string; when: string; traded: boolean };

function ord(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function facts({ data, team }: RoomCtx) {
  const stories = data.stories.filter((s) => s.rosterId === team.rosterId);
  const onRoster = new Set(team.players.map((p) => p.name));
  const seen = new Set<string>();
  const drops: Drop[] = [];
  for (const s of stories)
    for (const name of s.dropped)
      if (!seen.has(name) && !onRoster.has(name)) {
        seen.add(name);
        drops.push({ name, when: s.when, traded: s.kind === "trade" });
      }
  const addedWhen = new Map<string, string>();
  for (const s of stories) for (const name of s.added) if (!addedWhen.has(name)) addedWhen.set(name, s.when);
  const adds = [...addedWhen.keys()];
  /** Added AND cut again inside the story window. */
  const revolving = adds.find((n) => seen.has(n));

  const ordered = [...team.players.filter((p) => p.starter), ...team.players.filter((p) => !p.starter)];
  const stalls = ordered.slice(0, 8);
  const board = ordered.slice(8);
  const isNew = (p: Player) => addedWhen.has(p.name);

  const people = ordered.filter((p) => p.pos !== "DEF");
  const newGuy = people.find(isNew);
  const starters = people.filter((p) => p.starter && p !== newGuy);
  const bench = people.filter((p) => !p.starter && p !== newGuy);

  const byRank = [...data.teams].sort((a, b) => a.rank - b.rank);
  const leader = byRank[0];
  const second = byRank[1] ?? byRank[0];
  const last = byRank[byRank.length - 1];
  const rival = byRank.find((t) => t.rank === team.rank - 1) ?? byRank.find((t) => t.rank === team.rank + 1) ?? leader;
  const busiest = [...data.teams].filter((t) => t.rosterId !== team.rosterId).sort((a, b) => b.moves - a.moves)[0];

  const n = Math.abs(team.streak);
  return {
    team,
    stories,
    drops,
    adds,
    addedWhen,
    revolving,
    stalls,
    board,
    isNew,
    newGuy,
    star1: starters[0] as Player | undefined,
    star2: starters[1] as Player | undefined,
    bench1: bench[0] as Player | undefined,
    bench2: bench[1] as Player | undefined,
    onBoard: (p: Player | undefined) => !!p && board.includes(p),
    leader,
    second,
    last,
    rival,
    busiest,
    size: data.teams.length,
    rec: `${team.wins}-${team.losses}`,
    n,
    win: team.streak > 0,
    lose: team.streak < 0,
    moves: team.moves,
  };
}
type Facts = ReturnType<typeof facts>;

const pid = (p: Player) => `p-${p.id}`;
const last = (name: string) => name.split(" ").slice(-1)[0];

/* ---------- writing ---------- */

function gmMood(f: Facts): Mood {
  if (f.team.streak >= 3) return "smug";
  if (f.team.streak >= 1) return "happy";
  if (f.team.streak <= -3) return "panic";
  if (f.team.streak <= -1) return "sad";
  return "neutral";
}

function janitorMood(f: Facts): Mood {
  if (f.moves >= 6) return "panic";
  if (f.moves >= 3) return "angry";
  if (f.moves >= 1) return "sad";
  return "neutral";
}

function opener(f: Facts) {
  const { n, rec } = f;
  if (f.team.streak >= 3) return `Gentlemen. ${n} straight. I'd like to thank the one person who made this possible: me.`;
  if (f.win) return `Big win. HUGE. We're ${rec} and we are back, baby. Bring it in.`;
  if (f.team.streak <= -3) return `Okay. ${n} losses in a row. Nobody panic. I have a speech and it is laminated.`;
  if (f.lose) return `Tough loss. ${rec}. But losing builds character, and holy shit are we full of character.`;
  return `Alright, bring it in. ${rec}. The season is not over. Probably.`;
}

function starReply(f: Facts) {
  const m = f.team.manager;
  if (f.team.streak >= 3) return `We won ${f.n} straight IN SPITE of you, ${m}. You set lineups like you're defusing a bomb blindfolded.`;
  if (f.win) return `One win and he's doing a TED talk. Sit down, ${m}.`;
  if (f.team.streak <= -3) return `Laminated. ${f.n} straight losses and the thing he protected from moisture is the speech.`;
  if (f.lose) return `Character? I've got plenty. What I don't have is a manager who checks the injury report.`;
  return `"Probably." Inspiring stuff. Somebody get this man a podium so he can lean on it and lose.`;
}

function janitorMoves(f: Facts) {
  const m = f.moves;
  if (m === 0) return `Zero roster moves in seven days. Not one nameplate. I don't trust it. What the hell is he planning?`;
  if (m <= 2) return `${plural(m, "roster move")} this week. That's ${plural(m, "nameplate")} I had to unscrew. My wrist is filing a grievance.`;
  if (m <= 5) return `${m} MOVES in seven days. I've printed more nameplates than the DMV. I'm writing them in Sharpie now.`;
  return `${m} MOVES. SEVEN DAYS. I'm out of label tape, out of screws and out of my fucking mind.`;
}

function janitorLines(f: Facts): string[] {
  const d = f.drops;
  const lines = [janitorMoves(f)];
  if (d[0]) lines.push(`${d[0].name}. ${d[0].traded ? "Traded" : "Cut"} ${d[0].when}. His box is packed. His hook is still warm.`);
  if (d[1]) lines.push(`And ${d[1].name}. I've got a whole cardboard box section now. It's a fucking warehouse.`);
  if (f.revolving) lines.push(`${f.revolving}: added AND dropped. I made his plate and his box in the same week.`);
  if (f.moves === 0) {
    lines.push(`It's quiet. Too quiet. Every plate in here's the same as last week. Who's he hiding from?`);
    lines.push(`I oiled the screwdriver for nothing. Look at it. Shining. Unused. Like this team's waiver budget.`);
  } else if (f.moves >= 4) {
    lines.push(`I bought a label maker with my own money. ${f.team.manager} owes me ${plural(f.moves, "roll")} of tape.`);
    lines.push(`Don't learn anybody's name. Seriously. Don't.`);
  }
  if (f.busiest && f.busiest.moves > f.moves) lines.push(`At least we're not ${f.busiest.manager}. ${f.busiest.moves} moves. Their janitor quit.`);
  lines.push(`Owner approval's at ${f.team.approval}%. ${f.team.approval < 35 ? "The mop has a better rating." : f.team.approval > 70 ? "Don't get used to it." : "Mediocre. Like the plumbing."}`);
  return lines;
}

function gmLines(f: Facts): string[] {
  const { team, rival, leader } = f;
  const lines = [opener(f)];
  if (f.adds[0]) lines.push(`Our newest weapon: ${f.adds[0]}. I watched one highlight. ONE. That's called conviction.`);
  if (f.drops[0]) lines.push(`I made some tough calls. ${f.drops[0].name} knows what he did. I don't, but he does.`);
  if (f.moves === 0) lines.push(`No moves this week. That's called confidence. Or my phone died. Either way, strength.`);
  if (team.rank === 1) lines.push(`Number one in the league. Everybody's chasing us. ${f.second.manager} especially, but badly.`);
  else if (team.rank >= f.size - 1) lines.push(`${ord(team.rank)} out of ${f.size}. People say rock bottom. I say solid foundation.`);
  else lines.push(`We're ${ord(team.rank)}. ${rival.manager} is ${ord(rival.rank)}. One good week and we pass them. One normal week and we don't.`);
  if (leader.rosterId !== team.rosterId) lines.push(`${leader.manager} is ${leader.wins}-${leader.losses}. Fluke. Seven-month fluke, but a fluke.`);
  lines.push(`Approval at ${team.approval}%? Polls are for people who can't read a scoreboard.`);
  return lines;
}

function starterLines(p: Player, f: Facts, k: number): string[] {
  const m = f.team.manager;
  const lines = f.win
    ? [
        `${f.n} straight and he still talks to us like we owe him money.`,
        `I'm ${p.pos}1 on a ${f.rec} team and my nameplate is ${f.moves >= 3 ? "held on with tape" : "crooked"}. Respect, huh?`,
        `Every Sunday I score, and every Monday ${m} explains how he "saw it coming."`,
      ]
    : f.lose
      ? [
          `${f.n} straight losses. I've been out there. ${m} has been "monitoring the situation."`,
          `I check my phone before kickoff just to see if I'm still on this team.`,
          `He benched the right guy one time in ${f.team.wins + f.team.losses} games and framed the screenshot.`,
        ]
      : [
          `${f.rec}. We're not good, we're not bad, we're a participation trophy with a group chat.`,
          `${m} said "trust the process." I asked what the process was. He said "vibes."`,
        ];
  lines.push(`We're ${ord(f.team.rank)}. ${f.leader.rosterId === f.team.rosterId ? "First. And he STILL found a way to make it stressful." : `${f.leader.manager} has a team. We have a vibe.`}`);
  if (f.drops[k]) lines.push(`${f.drops[k].name} had the stall next to mine. Now he's a box on the floor with "CUT" on it.`);
  lines.push(`Tell ${m} the bobblehead on my shoulders is the only part of me he's ever studied.`);
  return lines;
}

function benchLines(p: Player, f: Facts): string[] {
  const lines = [
    f.onBoard(p)
      ? `I don't even get a locker. I'm in dry-erase marker on a whiteboard. One sneeze and I'm gone.`
      : `Bench again. My stall's so far from the field I need a bus pass.`,
    `${f.rec} and I can't get on the field. What exactly is the bar here? Show me the bar.`,
    f.win
      ? `We're winning without me. That's the most humiliating way to be right.`
      : `We're losing without me. I could lose WITH me. Give me the chance to lose!`,
    `Every time the janitor walks by with a screwdriver I stop breathing.`,
    f.star1 ? `${f.star1.name} gets a stall AND a photo. I get "${p.pos}" written next to a doodle.` : `They took my photo down to save on frames.`,
  ];
  if (f.drops[0]) lines.push(`They cut ${f.drops[0].name}. He sat right there. Now he's cardboard.`);
  return lines;
}

function newGuyLines(p: Player, f: Facts): string[] {
  const when = f.addedWhen.get(p.name) ?? "this week";
  return [
    `Signed ${when}. Why is there a box in here with somebody else's name crossed out?`,
    `The janitor measured me for a cardboard box during orientation.`,
    `${f.team.manager} called me "the missing piece." Then he called the last guy that too.`,
    `Do I unpack? Nobody here unpacks. That's a bad sign, right?`,
    f.moves >= 3 ? `${f.moves} moves this week. I'm not learning anyone's name. They're not learning mine.` : `I'm the new guy. Apparently that's the most stable job on this team.`,
  ];
}

/* ---------- room ---------- */

const room: RoomDef = {
  id: "locker",
  name: "Locker Room",
  width: 1260,
  floorY: FLOOR,
  spawnX: 230,
  doors: [
    { x: 72, to: "hub", label: "Main Street" },
    { x: 1180, to: "stadium", label: "The Stadium" },
  ],
  blurb: (ctx) => {
    const f = facts(ctx);
    const pep = f.win ? `a ${f.n}-game win streak pep talk` : f.lose ? `a pep talk ${f.n} losses too late` : `a ${f.rec} pep talk`;
    const jan =
      f.moves === 0
        ? "the janitor is suspicious of the silence"
        : f.drops[0]
          ? `the janitor is boxing up ${f.drops[0].name}`
          : `the janitor has swapped ${plural(f.moves, "nameplate")} this week`;
    return `${ctx.team.manager} is giving ${pep}; ${jan}.`;
  },
  npcs: (ctx) => {
    const f = facts(ctx);
    const { team } = ctx;
    const list: NpcSpec[] = [];

    list.push({
      id: "reporter",
      name: "Beat Reporter",
      look: cast("reporter"),
      x: 175,
      scale: 0.96,
      behavior: "wander",
      range: 30,
      speed: 40,
      voice: "reporter",
      mood: "smug",
      lines: [
        f.stories[0] ? `Got a quote? The headline's "${f.stories[0].headline}." I just need you to cry a little.` : `Not one transaction in the log. Quiet GMs are either geniuses or asleep. Guess which.`,
        `Is it true the players have a group chat called "${last(team.manager)} Out"? Asking for my editor.`,
        `${team.manager}, ${f.rec}, ${ord(team.rank)} place. Any regrets? Any at all? Pick one.`,
        f.drops[0] ? `I'm told ${f.drops[0].name} found out from the box. Can you confirm the box?` : `No cuts this week. I'm checking the dumpster anyway. It's called journalism.`,
        `Nobody saw me. I'm a towel.`,
      ],
    });

    const placed: [Player | undefined, number, "star" | "bench" | "new"][] = [
      [f.bench1, 295, "bench"],
      [f.star1, 405, "star"],
      [f.star2, 645, "star"],
      [f.newGuy ?? f.bench2, 760, f.newGuy ? "new" : "bench"],
    ];
    placed.forEach(([p, x, kind], k) => {
      if (!p) return;
      const lines = kind === "new" ? newGuyLines(p, f) : kind === "bench" ? benchLines(p, f) : starterLines(p, f, k);
      list.push({
        id: pid(p),
        name: p.name,
        role: kind === "bench" ? "Bench" : kind === "new" ? "New signing" : "Starter",
        look: playerLook(p, team),
        x,
        facing: x < 525 ? 1 : -1,
        scale: 0.94 + ((p.name.length + k) % 4) * 0.03,
        behavior: kind === "new" ? "pace" : kind === "bench" ? "wander" : "idle",
        range: kind === "new" ? 35 : 45,
        speed: kind === "new" ? 30 : 45,
        voice: "player",
        mood: kind === "bench" ? (f.win ? "sad" : "angry") : kind === "new" ? "panic" : f.win ? "smug" : f.lose ? "angry" : "neutral",
        lines,
      });
    });

    list.push({
      id: "gm",
      name: team.manager,
      role: "GM",
      look: gmLook(team),
      x: 525,
      behavior: "wander",
      range: 45,
      speed: 35,
      voice: "gm",
      mood: gmMood(f),
      lines: gmLines(f),
    });

    list.push({
      id: "janitor",
      name: "Equipment Manager",
      role: "Janitor",
      look: cast("janitor"),
      x: 880,
      behavior: f.moves >= 3 ? "pace" : "wander",
      range: f.moves >= 3 ? 50 + f.moves * 6 : 40,
      speed: f.moves >= 3 ? 50 + f.moves * 12 : 30,
      voice: "janitor",
      mood: janitorMood(f),
      lines: janitorLines(f),
    });

    if (f.n >= 3) {
      list.push({
        id: "deb",
        name: "Deb",
        look: cast("deb"),
        x: 1080,
        facing: -1,
        behavior: "idle",
        voice: "deb",
        mood: f.win ? "neutral" : "smug",
        lines: f.win
          ? [
              `Deb here, for the "${f.n} straight" puff piece. Please, one of you say something that isn't about yourself.`,
              `${team.manager} has thanked himself four times. I've stopped writing it down.`,
              `${f.rec}. Somebody's going to get a statue. It's going to be ugly.`,
            ]
          : [
              `Deb, live from a locker room that has lost ${f.n} straight and smells exactly like it.`,
              `I asked the janitor for a comment. He just held up a screwdriver and stared.`,
              `${team.manager} won't take questions. He's taking deep breaths into a towel.`,
            ],
      });
    } else if (f.bench2 && f.newGuy) {
      const p = f.bench2;
      list.push({
        id: pid(p),
        name: p.name,
        role: "Bench",
        look: playerLook(p, team),
        x: 1070,
        facing: -1,
        scale: 0.97,
        behavior: "wander",
        range: 30,
        speed: 35,
        voice: "player",
        mood: "angry",
        lines: benchLines(p, f),
      });
    }
    return list;
  },
  script: (ctx) => {
    const f = facts(ctx);
    const m = ctx.team.manager;
    const L: { who: string; text: string }[] = [];
    const say = (who: string | undefined, text: string) => {
      if (who) L.push({ who, text });
    };
    const s1 = f.star1 && pid(f.star1);
    const s2 = f.star2 && pid(f.star2);
    const b1 = f.bench1 && pid(f.bench1);

    say("gm", opener(f));
    say(s1, starReply(f));
    say("janitor", janitorMoves(f));

    if (f.adds[0]) say("gm", `Which brings me to our newest weapon: ${f.adds[0]}. I watched one highlight. ONE. That's conviction.`);
    else if (f.drops[0]) say("gm", `I made some tough calls this week. ${f.drops[0].name} knows what he did.`);
    else say("gm", `No moves this week. That's called confidence. Or my phone died. Either way, strength.`);

    if (f.newGuy) {
      const when = f.addedWhen.get(f.newGuy.name) ?? "this week";
      say(pid(f.newGuy), f.drops[0] ? `Signed ${when}. Why is there a box in my stall with ${f.drops[0].name}'s name crossed out?` : `Signed ${when}. Is it normal the janitor measured me for a box?`);
    } else if (f.drops[0]) say(b1, `They cut ${f.drops[0].name}. He sat right there. Now he's a box by the lockers.`);

    if (f.revolving) say("janitor", `${f.revolving}? Added AND dropped. I made his nameplate and his box the same week, you lunatic.`);
    else if (f.drops[0])
      say("janitor", `${f.drops[0].name}: plate made, plate unscrewed, box packed. ${f.drops[0].traded ? "Traded" : "Cut"} ${f.drops[0].when}. I've had sandwiches last longer.`);
    else say("janitor", `Every plate in here's the same as last week. Nobody cut, nobody signed. What is he hiding?`);
    if (f.drops[1]) say("janitor", `And ${f.drops[1].name}. And ${f.drops.length > 2 ? `${f.drops.length - 2} more` : "then you want me to mop"}. I need a forklift.`);

    const t = ctx.team;
    if (t.rank === 1) say("gm", `We are number one in this league. ${f.second.manager} is second and frankly should be embarrassed.`);
    else if (t.rank >= f.size - 1) say("gm", `${ord(t.rank)} out of ${f.size}. People call it rock bottom. I call it a solid foundation.`);
    else say("gm", `We're ${ord(t.rank)}. ${f.rival.manager} is ${ord(f.rival.rank)}. One good week and we pass them.`);

    if (f.bench1) {
      say(b1, f.onBoard(f.bench1) ? `${m}, I'm on the WHITEBOARD. In marker. Next to a play that's just X's losing to O's.` : `${m}, I've been on the bench so long my nameplate has a fossil.`);
      say("gm", `${last(f.bench1.name)}, buddy. You're a vital part of this team. Spiritually.`);
    }

    say(
      s2 ?? s1,
      f.win
        ? `${f.n} straight and he's taking credit. I watched him set the lineup with one eye shut.`
        : f.lose
          ? `I've been started, benched, started and blamed. ${f.rec}. The common factor is the guy with the clipboard.`
          : `${f.rec}. Perfectly mediocre. Like being managed by a coin flip with a Sleeper account.`,
    );

    say(
      "reporter",
      f.stories[0] ? `Off the record: "${f.stories[0].headline}." On the record: same thing, louder.` : `Not one transaction in the log. Quiet GMs are either geniuses or asleep.`,
    );
    say("gm", `No press in the locker room! Unless you're writing "genius." Then pull up a bench.`);
    if (f.n >= 3) say("deb", f.win ? `Deb, live from a locker room on a ${f.n}-game heater, somehow.` : `Deb, live from a locker room that's lost ${f.n} straight and smells like it.`);

    say(
      "janitor",
      `Owner approval: ${t.approval}%. ${t.approval < 35 ? "I've seen higher numbers on the mop bucket." : t.approval > 70 ? "Don't get used to it. I've unscrewed plates off better teams." : "Mediocre. Like the plumbing."}`,
    );
    say("gm", `Alright, hands in! "${t.wins + 1} wins" on three. One, two...`);
    say(s1, `Nobody's putting their hand in, ${m}.`);
    say(
      "janitor",
      f.moves >= 3
        ? `Don't touch the waiver wire. I am BEGGING you. I have a family of screwdrivers to feed.`
        : f.moves === 0
          ? `I'm keeping the screwdriver in my hand. Silence like this means something big is coming.`
          : `Fine. I'll put my hand in. Mostly to stop him from signing anybody.`,
    );
    return L;
  },
  Background: (ctx) => <LockerBackground {...ctx} />,
};

export default room;

/* ---------- overlays ---------- */

function fit(text: string, max: number, width: number) {
  return Math.min(max, width / Math.max(1, text.length * 0.47));
}

function Nameplate({ p, x, isNew, cobweb }: { p: Player; x: number; isNew: boolean; cobweb: boolean }) {
  const parts = p.name.split(" ");
  const name = (p.name.length > 14 && parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(" ")}` : p.name).toUpperCase();
  return (
    <g>
      <rect x={x - 45} y={88} width={90} height={31} rx={3} fill="#f3ecd2" stroke={INK} strokeWidth={2} />
      <circle cx={x - 40} cy={93} r={1.6} fill={INK} />
      <circle cx={x + 40} cy={93} r={1.6} fill={INK} />
      {isNew && <rect x={x - 44} y={89} width={88} height={6} fill="#fde047" opacity={0.75} />}
      <text x={x} y={106} textAnchor="middle" fontSize={fit(name, 15, 82)} fill={INK} style={SIGN}>
        {name}
      </text>
      <text x={x} y={116} textAnchor="middle" fontSize={8} fontWeight={700} fill="#475569" letterSpacing={0.5}>
        {p.pos} · {p.nfl ?? "FA"}
      </text>
      {cobweb && (
        <g fill="none" stroke="#e2e8f0" strokeWidth={0.8} opacity={0.75}>
          <path d={`M${x + 45} 88 l-14 0 M${x + 45} 88 l0 14 M${x + 45} 88 l-11 9`} />
          <path d={`M${x + 38} 88 q-1 5 7 7 M${x + 34} 88 q-1 9 11 11`} />
          <path d={`M${x - 45} 119 l12 0 M${x - 45} 119 l0 -10 M${x - 45} 119 l9 -7`} />
          <path d={`M${x - 39} 119 q1 -4 -6 -5`} />
        </g>
      )}
      {isNew && (
        <g transform={`translate(${x + 40} 86)`}>
          <g className="locker-new">
            <path d="M0 -14 L4 -5 L14 -6 L7 1 L11 10 L1 6 L-7 12 L-6 3 L-14 -2 L-4 -5 Z" fill="#22c55e" stroke={INK} strokeWidth={1.5} />
            <text x={0} y={3} textAnchor="middle" fontSize={8.5} fill="#fff" style={SIGN}>
              NEW
            </text>
          </g>
        </g>
      )}
    </g>
  );
}

function Photo({ p, x, i }: { p: Player; x: number; i: number }) {
  const photo = p.headshot.includes("/players/");
  const id = `locker-ph-${i}`;
  return (
    <g>
      <path d={`M${x - 18} 170 L${x} 181 L${x + 18} 170`} fill="none" stroke="#1e293b" strokeWidth={1.2} />
      <rect x={x - 37} y={180} width={74} height={56} rx={9} fill="#fff" stroke={INK} strokeWidth={3} />
      <clipPath id={id}>
        <rect x={x - 33} y={184} width={66} height={48} rx={6} />
      </clipPath>
      <rect x={x - 33} y={184} width={66} height={48} fill="#e5e7eb" />
      <image
        href={p.headshot}
        x={x - 33}
        y={photo ? 184 : 188}
        width={66}
        height={photo ? 48 : 40}
        preserveAspectRatio={photo ? "xMidYMid slice" : "xMidYMid meet"}
        clipPath={`url(#${id})`}
      />
    </g>
  );
}

function OldPlate({ d, x }: { d: Drop; x: number }) {
  const name = d.name.toUpperCase();
  return (
    <g transform={`translate(${x - 34} 122)`}>
      <g className="locker-swing">
        <circle cx={4} cy={4} r={2} fill={INK} />
        <rect x={0} y={0} width={68} height={18} rx={2} fill="#cbbf9a" stroke={INK} strokeWidth={1.5} />
        <text x={34} y={13} textAnchor="middle" fontSize={fit(name, 11, 62)} fill="#57534e" style={SIGN}>
          {name}
        </text>
        <path d="M3 3 L65 15 M3 15 L65 3" stroke="#dc2626" strokeWidth={2.4} strokeLinecap="round" />
      </g>
    </g>
  );
}

function CutBox({ d, x, k }: { d: Drop; x: number; k: number }) {
  const tilt = ((k * 7) % 9) - 4;
  return (
    <g transform={`translate(${x} 404) rotate(${tilt * 0.6})`}>
      <path d="M-33 -40 L-41 -50 L-4 -50 L0 -40 Z" fill="#b9864f" stroke={INK} strokeWidth={1.5} />
      <path d="M33 -40 L40 -49 L6 -49 L0 -40 Z" fill="#c8955c" stroke={INK} strokeWidth={1.5} />
      <rect x={-33} y={-40} width={66} height={40} fill="#d4a46a" stroke={INK} strokeWidth={2} />
      <text x={0} y={-27} textAnchor="middle" fontSize={fit(d.name, 9.5, 60)} fill={INK} style={MARKER}>
        {d.name}
      </text>
      <g transform={`translate(0 -15) rotate(${-10 + tilt})`}>
        <rect x={-21} y={-8} width={42} height={14} rx={2} fill="none" stroke="#dc2626" strokeWidth={2} />
        <text x={0} y={3.5} textAnchor="middle" fontSize={11} fill="#dc2626" style={SIGN}>
          {d.traded ? "TRADED" : "CUT"}
        </text>
      </g>
      <text x={0} y={-3} textAnchor="middle" fontSize={6.5} fontWeight={700} fill="#44403c">
        {d.when}
      </text>
    </g>
  );
}

function StreakBanner({ team }: { team: Team }) {
  const n = Math.abs(team.streak);
  const rec = `${team.wins}-${team.losses}`;
  if (team.streak > 0)
    return (
      <g transform="translate(365 60)">
        <g className="bobsign">
          <path d="M-120 -24 L120 -24 L110 0 L120 24 L-120 24 L-110 0 Z" fill="#facc15" stroke={INK} strokeWidth={2.5} />
          <text x={0} y={3} textAnchor="middle" fontSize={23} fill={INK} style={SIGN}>
            {`${n}-GAME WIN STREAK · ${rec}`}
          </text>
          <text x={0} y={17} textAnchor="middle" fontSize={11} fill="#b91c1c" style={SIGN} letterSpacing={1}>
            {n >= 3 ? "DON'T TOUCH ANYTHING. DON'T WASH ANYTHING." : "DON'T TOUCH ANYTHING"}
          </text>
        </g>
        {n >= 3 &&
          [-100, -60, -20, 20, 60, 100].map((bx, i) => (
            <path key={bx} d={`M${bx - 14} -30 L${bx + 14} -30 L${bx} -12 Z`} fill={i % 2 ? "#dc2626" : "#fff"} stroke={INK} strokeWidth={1} transform="translate(0 -6)" />
          ))}
      </g>
    );
  if (team.streak < 0)
    return (
      <g transform="translate(365 60)">
        <text x={-60} y={18} textAnchor="middle" fontSize={54} fill="#dc2626" opacity={0.9} transform="rotate(-6)" style={SIGN}>
          L{n}
        </text>
        <g transform="translate(55 0) rotate(3)">
          <rect x={-70} y={-20} width={140} height={40} fill="#f8fafc" stroke={INK} strokeWidth={2} />
          <rect x={-18} y={-26} width={36} height={10} fill="#e5e7eb" opacity={0.8} />
          <text x={0} y={-2} textAnchor="middle" fontSize={15} fill={INK} style={MARKER}>
            {rec}
          </text>
          <text x={0} y={14} textAnchor="middle" fontSize={11} fill="#dc2626" style={MARKER}>
            {n >= 5 ? "lockers for sale. ask owner." : "who did this"}
          </text>
        </g>
      </g>
    );
  return (
    <g transform="translate(365 60) rotate(-2)">
      <rect x={-80} y={-20} width={160} height={40} fill="#f8fafc" stroke={INK} strokeWidth={2} />
      <rect x={-18} y={-26} width={36} height={10} fill="#e5e7eb" opacity={0.8} />
      <text x={0} y={8} textAnchor="middle" fontSize={22} fill={INK} style={SIGN}>
        RECORD {rec}
      </text>
    </g>
  );
}

function MovesCounter({ team }: { team: Team }) {
  const m = team.moves;
  const note = m === 0 ? "suspicious." : m >= 6 ? "SEND HELP" : m >= 3 ? "stop. please." : "ugh";
  return (
    <g transform="translate(900 58)">
      <rect x={-105} y={-24} width={210} height={48} rx={4} fill="#1e293b" stroke={INK} strokeWidth={2.5} />
      <text x={-40} y={-7} textAnchor="middle" fontSize={11} fill="#cbd5e1" style={SIGN} letterSpacing={0.6}>
        ROSTER MOVES
      </text>
      <text x={-40} y={7} textAnchor="middle" fontSize={11} fill="#cbd5e1" style={SIGN} letterSpacing={0.6}>
        LAST 7 DAYS
      </text>
      <rect x={26} y={-19} width={44} height={38} rx={3} fill="#0b0f1a" stroke="#475569" />
      <text x={48} y={13} textAnchor="middle" fontSize={34} fill={m >= 3 ? "#f87171" : m === 0 ? "#94a3b8" : "#fde047"} style={SIGN} className={m >= 4 ? "blink" : undefined}>
        {m}
      </text>
      <g transform="translate(-40 23) rotate(-4)">
        <rect x={-38} y={-6} width={76} height={14} fill="#fef08a" stroke={INK} strokeWidth={1} />
        <text x={0} y={4.5} textAnchor="middle" fontSize={9} fill={INK} style={MARKER}>
          {note}
        </text>
      </g>
    </g>
  );
}

function DepthChart({ f }: { f: Facts }) {
  const rows = f.board;
  const step = rows.length > 8 ? 92 / rows.length : 11.5;
  return (
    <g>
      <rect x={1073} y={86} width={180} height={142} fill="#f1f5f9" opacity={0.96} />
      <text x={1163} y={104} textAnchor="middle" fontSize={15} fill="#1d4ed8" style={MARKER}>
        DEPTH CHART
      </text>
      <text x={1163} y={118} textAnchor="middle" fontSize={10} fill="#dc2626" style={MARKER}>
        {f.rec} · {f.win ? `won ${f.n}` : f.lose ? `lost ${f.n}` : "no streak"} · {ord(f.team.rank)}
      </text>
      <line x1={1085} y1={122} x2={1241} y2={122} stroke="#1d4ed8" strokeWidth={1} />
      {rows.length === 0 && (
        <text x={1163} y={150} textAnchor="middle" fontSize={11} fill={INK} style={MARKER}>
          no bench. no depth. no plan.
        </text>
      )}
      {rows.map((p, i) => (
        <text key={p.id} x={1083} y={133 + i * step} fontSize={Math.min(10, step - 1)} fill={INK} style={MARKER}>
          <tspan fill="#1d4ed8">{p.pos}</tspan> {p.name}
          <tspan fill="#64748b" fontSize={7.5}> {p.nfl ?? "FA"}</tspan>
          {f.isNew(p) && <tspan fill="#16a34a"> NEW!</tspan>}
          {!p.starter ? null : <tspan fill="#dc2626"> (starts)</tspan>}
        </text>
      ))}
    </g>
  );
}

function LockerBackground(ctx: RoomCtx) {
  const f = facts(ctx);
  const { team } = ctx;
  const confetti = f.win ? Array.from({ length: 26 }, (_, i) => i) : [];
  return (
    <>
      <image href="/art/locker.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />

      {/* Fluorescent tube dies over a losing team. */}
      {f.lose && <rect className="locker-flicker" x={500} y={16} width={265} height={34} fill="#0b0f1a" />}

      <StreakBanner team={team} />
      <MovesCounter team={team} />

      {f.stalls.map((p, i) => (
        <g key={p.id}>
          <Photo p={p} x={STALLS[i]} i={i} />
          {f.drops[i] && <OldPlate d={f.drops[i]} x={STALLS[i]} />}
          <Nameplate p={p} x={STALLS[i]} isNew={f.isNew(p)} cobweb={f.moves === 0} />
        </g>
      ))}

      <DepthChart f={f} />

      {/* Cardboard boxes for everyone this team recently cut. */}
      {f.drops.slice(0, 8).map((d, k) => (
        <CutBox key={d.name} d={d} x={STALLS[k] + (k % 2 ? 22 : -18)} k={k} />
      ))}

      {/* Revolving door: a pile of blank spare nameplates by the trash. */}
      {f.moves >= 4 &&
        Array.from({ length: Math.min(9, f.moves + 2) }, (_, i) => (
          <rect
            key={i}
            x={150 + ((i * 13) % 50)}
            y={384 + ((i * 5) % 12)}
            width={30}
            height={9}
            rx={1}
            fill="#f3ecd2"
            stroke={INK}
            strokeWidth={1}
            transform={`rotate(${((i * 37) % 50) - 25} ${165 + ((i * 13) % 50)} ${388 + ((i * 5) % 12)})`}
          />
        ))}

      {/* Winning: confetti and empty bottles. Losing: a fist-shaped dent. */}
      {confetti.map((i) => (
        <rect
          key={i}
          x={240 + ((i * 97) % 820)}
          y={390 + ((i * 53) % 120)}
          width={7}
          height={3}
          fill={["#facc15", "#dc2626", "#22c55e", "#3b82f6"][i % 4]}
          transform={`rotate(${(i * 41) % 180} ${244 + ((i * 97) % 820)} ${391 + ((i * 53) % 120)})`}
        />
      ))}
      {f.team.streak >= 3 &&
        [1055, 1090].map((bx, i) => (
          <g key={bx} transform={`translate(${bx} 400) rotate(${i ? 75 : -8})`}>
            <rect x={-5} y={-30} width={10} height={30} rx={3} fill="#166534" stroke={INK} strokeWidth={1.5} />
            <rect x={-2.5} y={-40} width={5} height={11} fill="#166534" stroke={INK} strokeWidth={1.2} />
            <rect x={-5} y={-18} width={10} height={8} fill="#fde047" />
          </g>
        ))}
      {f.lose && (
        <g transform={`translate(${STALLS[(team.rosterId + 3) % 8] + 30} 250)`} stroke={INK} strokeWidth={1.5} fill="none">
          <path d="M0 0 L-9 -6 M0 0 L8 -8 M0 0 L10 5 M0 0 L-6 9 M0 0 L1 -12" />
          <circle cx={0} cy={0} r={4} fill="#3f2a1a" />
        </g>
      )}
    </>
  );
}
