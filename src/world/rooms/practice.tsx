import { cast, gmLook, playerLook } from "../Character";
import type { Mood, NpcSpec, Player, RoomCtx, RoomDef, Team } from "../types";

const SIGN = { fontFamily: "var(--font-bebas), Impact, sans-serif" } as const;
const INK = "#0f172a";
const POS_ORDER = ["QB", "RB", "WR", "TE", "K", "DEF"];

const rec = (t: Team) => `${t.wins}-${t.losses}`;
const streakText = (t: Team) =>
  t.streak > 0
    ? `${t.streak} straight wins`
    : t.streak < 0
      ? `${-t.streak} straight losses`
      : "no streak, no pulse";
const posRank = (p: Player) => {
  const i = POS_ORDER.indexOf(p.pos);
  return i === -1 ? 9 : i;
};
const list = (names: string[]) =>
  names.length <= 1
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
const ordinal = (n: number) => {
  const s =
    n % 100 >= 11 && n % 100 <= 13
      ? "th"
      : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
};

/** Everything the room needs, derived purely from ctx. */
function scene({ data, team }: RoomCtx) {
  const standings = [...data.teams].sort((a, b) => a.rank - b.rank);
  const n = standings.length;
  const leader = standings[0];
  const bottom = standings[n - 1];
  // Rival: the team directly above in the standings (or directly below if we are first).
  const rival = standings[team.rank - 2] ?? standings[team.rank] ?? team;
  const starters = team.players
    .filter((p) => p.starter)
    .sort((a, b) => posRank(a) - posRank(b));
  const benchAll = team.players.filter((p) => !p.starter && p.pos !== "DEF");
  // Prefer a benched kicker (bitter) over the starting one (smug).
  const kicker =
    team.players.find((p) => p.pos === "K" && !p.starter) ??
    team.players.find((p) => p.pos === "K");
  const bench = benchAll.filter((p) => p.pos !== "K").slice(0, kicker ? 4 : 5);
  const ahead = (p: Player) =>
    starters.filter((s) => s.pos === p.pos).map((s) => s.name);
  const stories = data.stories.filter((s) => s.rosterId === team.rosterId);
  const added = [...new Set(stories.flatMap((s) => s.added))];
  const dropped = [...new Set(stories.flatMap((s) => s.dropped))];
  const winning =
    team.streak > 0 || (team.streak === 0 && team.wins > team.losses);
  const losing =
    team.streak < 0 || (team.streak === 0 && team.wins < team.losses);
  const chaos = team.moves >= 4;
  const top = team.rank <= 3;
  const cellar = team.rank >= n - 2;
  const busiest = [...data.teams].sort((a, b) => b.moves - a.moves)[0];
  return {
    standings,
    n,
    leader,
    bottom,
    rival,
    starters,
    benchAll,
    bench,
    kicker,
    ahead,
    stories,
    added,
    dropped,
    winning,
    losing,
    chaos,
    top,
    cellar,
    busiest,
  };
}

type Scene = ReturnType<typeof scene>;

function benchLines(
  p: Player,
  i: number,
  team: Team,
  s: Scene,
  week: number,
): string[] {
  const ahead = s.ahead(p);
  const newGuy = s.added.includes(p.name);
  const gripe = ahead.length
    ? `${list(ahead)} ${ahead.length > 1 ? "are" : "is"} starting at ${p.pos} over me. Say that out loud. Say it and tell me it makes sense.`
    : `Nobody even starts at ${p.pos} here. ${team.manager} would rather run a FLEX than run me.`;
  const lines = [
    gripe,
    s.winning
      ? `We're ${rec(team)}. Bench life is beautiful. Free Gatorade, no tackling, no accountability.`
      : s.losing
        ? `${rec(team)} and I'm STILL not starting? What exactly is the plan, ${team.manager}? Is there a plan?`
        : `We're ${rec(team)}. Perfectly average. And I can't even crack the lineup of an average team.`,
    `Week ${week} and I'm running drills on a Thursday next to a tackling dummy. The dummy has a better contract.`,
    s.losing
      ? `If anyone from ${s.leader.name} is watching: I am available. I am SO available. I'll bring my own cones.`
      : `Coach says "stay ready." Ready for what? ${ahead[0] ?? "The FLEX"} hasn't missed a snap all year.`,
    newGuy
      ? `I got signed this week. Nobody's told me where the bathroom is. I've been holding it since the waiver wire.`
      : s.chaos
        ? `Half these guys got here this week. I've been introduced to ${s.added[i % s.added.length] ?? "the new guy"} three times.`
        : `Same roster as last week. Same bench. Same view of ${ahead[0] ?? "the starters"}'s back.`,
  ];
  if (s.dropped.length)
    lines.push(
      `${s.dropped[i % s.dropped.length]} got cut this week. His cleats are still in the shed. I'm next. I can feel it.`,
    );
  return lines;
}

const room: RoomDef = {
  id: "practice",
  name: "Practice Field",
  width: 1260,
  floorY: 468,
  spawnX: 400,
  charScale: 0.82,
  doors: [
    { x: 95, to: "hub", label: "Main Street" },
    { x: 1190, to: "stadium", label: "The Stadium" },
  ],
  blurb: (ctx) => {
    const { team } = ctx;
    const s = scene(ctx);
    const b = s.bench[0];
    const who = b
      ? `${b.name} is mutinying over ${s.ahead(b)[0] ?? "the depth chart"}`
      : "the bench is mutinying";
    return `${team.name} (${rec(team)}) practice is collapsing: ${who}. Tap the coach to play 1v1.`;
  },

  npcs: (ctx) => {
    const { team, data } = ctx;
    const s = scene(ctx);
    const benchMood: Mood = s.winning ? "smug" : s.losing ? "panic" : "neutral";
    const out: NpcSpec[] = [
      {
        id: "fan",
        name: "Fence Guy Ronnie",
        role: "Heckler",
        look: cast("fan"),
        x: 215,
        scale: 1,
        behavior: "wander",
        range: 35,
        speed: 40,
        voice: "fan",
        mood: s.losing ? "angry" : s.winning ? "happy" : "neutral",
        lines: [
          `${rec(team)}! ${streakText(team)}! I drove forty minutes to watch you idiots run around cones!`,
          `${ordinal(team.rank)} place out of ${s.n}! ${s.cellar ? "Even the cones are embarrassed!" : s.top ? "And you STILL practice like shit!" : "Mediocrity! Live! Right here!"}`,
          `Owner approval is ${team.approval}%. I approve of you ${Math.max(0, team.approval - 20)}%. That's generous.`,
          `HEY ${team.manager.toUpperCase()}! ${s.leader.manager} is ${rec(s.leader)}! Go ask him how!`,
          s.busiest.moves > 0
            ? `${s.busiest.manager} made ${s.busiest.moves} moves this week! You made ${team.moves}! ${team.moves >= s.busiest.moves ? "Stop! STOP!" : "Do SOMETHING!"}`
            : "Nobody in this whole league made a move this week! Cowards! All of you!",
          `I'm not leaving this fence until somebody tackles the ${s.rival.manager} dummy properly.`,
        ],
      },
      {
        id: "trainer",
        name: "Trainer Sal",
        role: "Assistant",
        look: cast("janitor"),
        x: 335,
        behavior: "wander",
        range: 45,
        speed: 35,
        voice: "janitor",
        mood: "sad",
        lines: [
          "Hydrate. The Gatorade is from 2019. It's fine. Orange doesn't expire, it matures.",
          `I've taped ${team.players.length} ankles this week. Only ${s.starters.length} of them matter, apparently.`,
          s.chaos
            ? `${team.moves} new faces this week. I'm labelling the water bottles by number now. Names are pointless.`
            : team.moves === 0
              ? "No roster moves this week. Same guys, same smell. Honestly, I find it comforting."
              : `We added ${list(s.added.slice(0, 2)) || "somebody"} this week. I found out when he asked me where the field was.`,
          `Coach wants a "culture of accountability." We're ${rec(team)}. The culture is chaos and Icy Hot.`,
          'Every time somebody says "next man up" I lose a roll of tape. I\'m down to masking tape.',
          `The dummy with ${s.rival.manager}'s face is the most tackled object in this franchise.`,
        ],
      },
      {
        id: "coach",
        name: "Coach · 1v1 game",
        role: "Head Coach",
        look: cast("coach"),
        x: 480,
        behavior: "wander",
        range: 50,
        speed: 55,
        voice: "coach",
        mood: s.winning ? "smug" : "angry",
        action: "showdown",
        lines: [
          "Oklahoma drill! Bench squad! Pretend you'll ever play!",
          `We are ${rec(team)}! Run it like you're ${rec(team)}!`,
          `Tackle the dummy! The one with ${s.rival.manager}'s face!`,
          "Think you can coach better? Tap me. One on one. Real rosters. Let's go.",
          `${team.manager}, OFF my field!`,
        ],
      },
    ];

    const lanes = [
      { x: 565, range: 50, speed: 85 },
      { x: 750, range: 45, speed: 45 },
      { x: 870, range: 60, speed: 110 },
      { x: 700, range: 210, speed: 140 },
      { x: 810, range: 25, speed: 30 },
    ];
    s.bench.forEach((p, i) => {
      const lane = lanes[i % lanes.length];
      out.push({
        id: `b${i}`,
        name: p.name,
        role: `Bench ${p.pos}`,
        look: playerLook(p, team),
        x: lane.x,
        range: lane.range,
        speed: lane.speed,
        behavior: "pace",
        scale: [0.96, 1.02, 0.93, 1, 0.98][i],
        voice: "player",
        mood: benchMood,
        lines: benchLines(p, i, team, s, data.week),
      });
    });

    if (s.kicker) {
      const k = s.kicker;
      out.push({
        id: "k",
        name: k.name,
        role: "Kicker",
        look: playerLook(k, team),
        x: 985,
        behavior: "wander",
        range: 25,
        speed: 30,
        scale: 0.92,
        voice: "player",
        mood: k.starter ? "smug" : "sad",
        lines: k.starter
          ? [
              "I'm the kicker. I start every week. Nobody on this field can say that except me and the guys who aren't here.",
              "I've been standing here forty minutes. Can someone snap a ball. Anyone. Please.",
              `${s.bench[0]?.name ?? "The bench"} keeps asking me how to get on the field. Kick, buddy. Just kick.`,
              `We're ${rec(team)}. I want it on record that I was not consulted on any of it.`,
              "I don't do the Oklahoma drill. I do the Stand Near The Goalpost drill. Undefeated.",
            ]
          : [
              s.ahead(k)[0]
                ? `${team.manager} rosters TWO kickers and starts ${s.ahead(k)[0]}. I'm the backup kicker. That's not a job. That's a cry for help.`
                : "I'm a benched KICKER. Do you know how hard that is? There's one of us. ONE.",
              "Nobody has snapped me a ball in a week. I've been kicking the cooler.",
              `${team.manager} rosters a kicker he doesn't start. That's not strategy. That's a hostage situation.`,
              `We're ${rec(team)}. I could have helped. I'm just saying.`,
              "Somebody hold the ball. Anybody. Sal? Sal, hold the ball.",
            ],
      });
    }

    const lastMove = s.stories[0];
    out.push({
      id: "gm",
      name: team.manager,
      role: "GM",
      look: gmLook(team),
      x: 1085,
      behavior: "wander",
      range: 30,
      speed: 35,
      voice: "gm",
      mood:
        team.streak <= -3
          ? "sad"
          : team.streak >= 3
            ? "happy"
            : s.winning
              ? "smug"
              : "neutral",
      lines: [
        `I'm just observing. ${rec(team)}, ${ordinal(team.rank)} place. I have notes. They're on my phone. They're memes.`,
        s.bench[0]
          ? `Honestly ${s.bench[0].name} looks great. Am I starting him? Absolutely not. But he looks great.`
          : "Where's my bench? Did I drop the whole bench? I might have dropped the whole bench.",
        lastMove
          ? `"${lastMove.headline}." That's me. I did that. ${lastMove.when}. I stand by it, mostly.`
          : "No moves this week. I'm letting the roster marinate. That's a real strategy. I read it somewhere.",
        `Approval's at ${team.approval}%. ${team.approval >= 60 ? "Love that. Love me." : "That number is a typo. I've asked the league to look into it."}`,
        `If we beat ${s.rival.name} I'm getting that dummy bronzed.`,
        "Coach keeps telling me to get behind the cones. Respectfully: I pay for the cones.",
      ],
    });

    return out;
  },

  script: (ctx) => {
    const { team, data } = ctx;
    const s = scene(ctx);
    const [b0, b1, b2, b3] = s.bench;
    const a0 = b0 ? s.ahead(b0) : [];
    const a1 = b1 ? s.ahead(b1) : [];
    const lines: { who: string; text: string }[] = [];
    const add = (who: string, text: string) => lines.push({ who, text });

    add(
      "coach",
      `Bench squad! Oklahoma drill! ${b0 ? `${b0.name}, you're up.` : ""} Look like professionals for once in your lives!`,
    );
    if (b0)
      add(
        "b0",
        s.winning
          ? `Why? ${a0[0] ?? "The FLEX"} starts at ${b0.pos} anyway. We're ${rec(team)}. I'm gonna go lie under the sled.`
          : `Coach, are there scouts here? Anybody from ${s.leader.name}? Tell them I can catch. Tell them I'm cheap.`,
      );
    add(
      "trainer",
      "Water's ready. It's Gatorade from 2019. Do not ask questions about the Gatorade.",
    );
    if (b1)
      add(
        "b1",
        a1.length
          ? `Why the FUCK is ${a1[0]} ahead of me at ${b1.pos}? Did anyone watch the film? Did ${team.manager} watch the film?`
          : `There is no ${b1.pos} starting. The spot is EMPTY. And I'm still on the bench. Explain that, dumbass.`,
      );
    add(
      "gm",
      "I'm watching film right now. On my phone. It's a TikTok, but it's about football.",
    );
    add(
      "coach",
      `${team.manager}! Get off my field! Front office stays BEHIND the cones!`,
    );
    add(
      "gm",
      s.winning
        ? `Coach, I'm ${rec(team)} and ${ordinal(team.rank)} in the league. I stand wherever I want. I'm standing on the cones.`
        : `I'm ${rec(team)}. Every time I stand behind the cones we lose anyway. I'm trying something new.`,
    );
    add(
      "fan",
      `HEY ${team.manager.toUpperCase()}! ${rec(team)}! ${streakText(team)}! My foam finger has a better depth chart than you!`,
    );

    if (s.chaos) {
      const n0 = s.added[0] ?? "the new guy";
      const n1 = s.added[1] ?? n0;
      add(
        b2 ? "b2" : "trainer",
        "Sorry, who are you? Are you on this team? Is this even our field?",
      );
      add(
        b3 ? "b3" : "k",
        `I'm ${n0}. I think. I got signed this week. Or was that ${n1}?`,
      );
      add(
        b2 ? "b2" : "trainer",
        `I thought YOU were ${n1}. Everybody's new. Is this still ${team.name}?`,
      );
      add(
        "coach",
        `${team.moves} moves in seven days! I'm writing names on tape! On your FOREHEADS!`,
      );
    } else if (team.moves === 0) {
      add(
        "coach",
        "Zero moves this week. Same roster. Same idiots. Same drill. Same result.",
      );
      add(
        "trainer",
        "Some would call that stability, coach. I'd call it rigor mortis, but some would call it stability.",
      );
    } else {
      add(
        b2 ? "b2" : "trainer",
        s.added[0]
          ? `${team.manager} picked up ${s.added[0]} this week and didn't tell anyone. I found out from the transaction feed.`
          : `${team.manager} made ${team.moves} move${team.moves > 1 ? "s" : ""} this week. Nobody new showed up. Where do they GO?`,
      );
    }

    if (s.kicker)
      add(
        "k",
        "I'm the kicker. I've been standing here forty minutes. Can someone snap me a ball. Anyone.",
      );

    if (s.winning)
      add(
        b3 ? "b3" : b2 ? "b2" : "fan",
        team.streak > 0
          ? `${team.streak} straight wins. Practice is for losers, Coach. Literally. I'm napping on the tyres.`
          : `We're ${rec(team)}. Winning record. Practice is a formality. I'm napping on the tyres.`,
      );
    else if (s.losing)
      add(
        b3 ? "b3" : b2 ? "b2" : "fan",
        team.streak < 0
          ? `${-team.streak} straight losses. I'm emailing my highlight tape to ${s.leader.manager}. He's ${rec(s.leader)}. He needs depth.`
          : `${rec(team)}. I'm emailing my highlight tape to ${s.leader.manager}. Respectfully, this place is a sinking ship.`,
      );
    else
      add(
        b3 ? "b3" : "trainer",
        `${rec(team)}. Dead even. We're not good enough to celebrate or bad enough to blow it up. Hell.`,
      );

    add(
      "coach",
      `THAT'S IT! Everybody hit the dummy! The one with ${s.rival.manager}'s face on it!`,
    );
    if (b0) add("b0", "Finally. A drill I believe in.");
    add(
      "fan",
      s.rival.rosterId === team.rosterId
        ? "You're tackling a dummy of YOURSELF?! Fitting!"
        : `${s.rival.name} is ${rec(s.rival)} and RIGHT next to you in the standings and you're taking water breaks?!`,
    );
    add("trainer", "Coach, the dummy's starting to look scared.");
    add("coach", "Good.");
    add(
      "gm",
      "New plan. Everybody starts. All of them. Is that allowed? Who do I call about that?",
    );
    add(
      "coach",
      `No, it is NOT allowed, dumbass! It's ${s.starters.length} slots! It's been ${s.starters.length} slots since August!`,
    );
    add(
      "fan",
      team.rank === s.n
        ? `DEAD LAST! ${s.n} teams and you're number ${s.n}! ${s.bottom.manager} is YOU, buddy!`
        : team.rank === 1
          ? `FIRST PLACE and you still look like shit at practice! Unbelievable!`
          : s.cellar
            ? `${ordinal(team.rank)} place! Only ${s.bottom.name} is keeping you off the bottom! Send them a fruit basket!`
            : `${ordinal(team.rank)} place! Week ${data.week}! The definition of NOTHING!`,
    );
    add(
      "coach",
      "Run it again! From the top! And somebody snap the kicker a ball!",
    );

    const present = new Set(room.npcs(ctx).map((n) => n.id));
    return lines.filter((l) => present.has(l.who));
  },

  Background: (ctx) => {
    const { team, data } = ctx;
    const s = scene(ctx);
    const benchNames = s.benchAll.slice(0, 9);
    const rowH = 11.5;
    const rows = Math.max(s.starters.length, benchNames.length, 1);
    const boardH = 36 + rows * rowH + 8;
    const nameFs = Math.min(
      28,
      270 / Math.max(8, `${team.name} practice`.length * 0.46),
    );
    const days =
      team.streak !== 0 ? Math.abs(team.streak) * 7 : team.wins + team.losses;
    const daysTitle =
      team.streak < 0
        ? ["DAYS SINCE", "OUR LAST WIN"]
        : team.streak > 0
          ? ["DAYS WITHOUT", "A LOSS"]
          : ["WEEKS OF", "PURE MEDIOCRITY"];
    const watch = s.top
      ? "CLINCH WATCH: LIVE"
      : s.cellar
        ? "ELIMINATION WATCH: LIVE"
        : "PLAYOFF ODDS: VIBES";
    const short = (name: string) =>
      name.length > 17 ? `${name.slice(0, 16)}.` : name;
    return (
      <>
        <image
          href="/art/practice.jpg"
          x={0}
          y={0}
          width={1260}
          height={540}
          preserveAspectRatio="none"
        />

        {/* Shed door sign */}
        <g transform="translate(116 284)">
          <rect
            x={0}
            y={0}
            width={50}
            height={34}
            rx={2}
            fill="#fef3c7"
            stroke={INK}
            strokeWidth={2}
          />
          <text
            x={25}
            y={14}
            textAnchor="middle"
            fontSize={11}
            fill={INK}
            style={SIGN}
          >
            BENCH
          </text>
          <text
            x={25}
            y={27}
            textAnchor="middle"
            fontSize={8}
            fill="#b91c1c"
            style={SIGN}
          >
            STARTERS → STADIUM
          </text>
        </g>

        {/* Practice scoreboard */}
        <g transform="translate(455 64)">
          <rect
            x={30}
            y={88}
            width={8}
            height={80}
            fill="#475569"
            stroke={INK}
            strokeWidth={2}
          />
          <rect
            x={272}
            y={88}
            width={8}
            height={80}
            fill="#475569"
            stroke={INK}
            strokeWidth={2}
          />
          <rect
            x={0}
            y={0}
            width={310}
            height={92}
            rx={6}
            fill="#111827"
            stroke={INK}
            strokeWidth={4}
          />
          <rect x={6} y={6} width={298} height={30} rx={3} fill="#b91c1c" />
          <text
            x={155}
            y={22 + nameFs * 0.33}
            textAnchor="middle"
            fontSize={nameFs}
            fill="#fff"
            style={SIGN}
          >
            {team.name} practice
          </text>
          {[
            ["REC", rec(team)],
            ["RANK", `${team.rank}/${s.n}`],
            [
              "STREAK",
              team.streak > 0
                ? `W${team.streak}`
                : team.streak < 0
                  ? `L${-team.streak}`
                  : "—",
            ],
            ["WEEK", `${data.week}`],
          ].map(([k, v], i) => (
            <g key={k} transform={`translate(${42 + i * 75} 0)`}>
              <text
                x={0}
                y={52}
                textAnchor="middle"
                fontSize={11}
                fill="#94a3b8"
                style={SIGN}
              >
                {k}
              </text>
              <text
                x={0}
                y={80}
                textAnchor="middle"
                fontSize={26}
                fill="#fbbf24"
                style={SIGN}
                className={i === 2 && team.streak < 0 ? "blink" : undefined}
              >
                {v}
              </text>
            </g>
          ))}
        </g>

        {/* Depth chart whiteboard */}
        <g transform={`translate(198 ${Math.max(64, 226 - boardH)})`}>
          <rect
            x={14}
            y={boardH - 4}
            width={6}
            height={60}
            fill="#64748b"
            stroke={INK}
            strokeWidth={1.5}
          />
          <rect
            x={172}
            y={boardH - 4}
            width={6}
            height={60}
            fill="#64748b"
            stroke={INK}
            strokeWidth={1.5}
          />
          <rect
            x={0}
            y={0}
            width={192}
            height={boardH}
            rx={4}
            fill="#f8fafc"
            stroke={INK}
            strokeWidth={3}
          />
          <text
            x={96}
            y={17}
            textAnchor="middle"
            fontSize={15}
            fill={INK}
            style={SIGN}
          >
            DEPTH CHART · WK {data.week}
          </text>
          <line
            x1={96}
            y1={24}
            x2={96}
            y2={boardH - 6}
            stroke="#cbd5e1"
            strokeWidth={1.5}
          />
          <text x={8} y={33} fontSize={10} fill="#15803d" style={SIGN}>
            STARTERS
          </text>
          <text x={102} y={33} fontSize={10} fill="#b91c1c" style={SIGN}>
            BENCH (FURIOUS)
          </text>
          {s.starters.map((p, i) => (
            <text
              key={p.id}
              x={8}
              y={46 + i * rowH}
              fontSize={9.5}
              fill={INK}
              style={SIGN}
            >
              <tspan fill="#1d4ed8">{p.pos}</tspan> {short(p.name)}
            </text>
          ))}
          {benchNames.map((p, i) => (
            <text
              key={p.id}
              x={102}
              y={46 + i * rowH}
              fontSize={9.5}
              fill="#475569"
              style={SIGN}
            >
              <tspan fill="#b91c1c">{p.pos}</tspan> {short(p.name)}
            </text>
          ))}
          {!benchNames.length && (
            <text x={102} y={46} fontSize={9.5} fill="#475569" style={SIGN}>
              NOBODY. HE CUT THEM ALL.
            </text>
          )}
          <path
            d={`M150 ${boardH - 20} q10 -12 22 -2`}
            stroke="#b91c1c"
            strokeWidth={2}
            fill="none"
          />
        </g>

        {/* "Days since" sign hanging from the filming tower */}
        <g transform="translate(951 96)">
          <line x1={12} y1={-4} x2={12} y2={4} stroke={INK} strokeWidth={2} />
          <line x1={108} y1={-4} x2={108} y2={4} stroke={INK} strokeWidth={2} />
          <g className="wobble">
            <rect
              x={0}
              y={4}
              width={120}
              height={84}
              rx={3}
              fill="#fefce8"
              stroke={INK}
              strokeWidth={3}
            />
            <text
              x={60}
              y={20}
              textAnchor="middle"
              fontSize={12}
              fill={INK}
              style={SIGN}
            >
              {daysTitle[0]}
            </text>
            <text
              x={60}
              y={32}
              textAnchor="middle"
              fontSize={12}
              fill={INK}
              style={SIGN}
            >
              {daysTitle[1]}
            </text>
            <rect x={34} y={36} width={52} height={30} rx={2} fill="#111827" />
            <text
              x={60}
              y={61}
              textAnchor="middle"
              fontSize={26}
              fill={team.streak < 0 ? "#f87171" : "#4ade80"}
              style={SIGN}
              className="blink"
            >
              {days}
            </text>
            <text
              x={60}
              y={80}
              textAnchor="middle"
              fontSize={10}
              fill={s.cellar ? "#b91c1c" : s.top ? "#15803d" : "#475569"}
              style={SIGN}
            >
              {watch}
            </text>
          </g>
        </g>

        {/* Drill cones */}
        {[500, 570, 640, 710, 780, 850, 920].map((x, i) => (
          <g key={x} transform={`translate(${x} ${388 + (i % 2) * 8})`}>
            <path
              d="M-7 0 L-2 -16 L2 -16 L7 0 Z"
              fill="#f97316"
              stroke={INK}
              strokeWidth={1.5}
            />
            <rect
              x={-9}
              y={-1}
              width={18}
              height={3}
              fill="#ea580c"
              stroke={INK}
              strokeWidth={1}
            />
            <rect x={-4} y={-10} width={8} height={2.5} fill="#fff" />
          </g>
        ))}
      </>
    );
  },

  Foreground: (ctx) => {
    const { rival } = scene(ctx);
    const dummyName =
      rival.manager.length > 13
        ? `${rival.manager.slice(0, 12)}.`
        : rival.manager;
    const clip = `practice-rival-${rival.rosterId}`;
    return (
      <>
        {/* Knocked-over tackling dummy wearing the face of the team next door in the standings */}
        <g transform="translate(560 486) rotate(-3)">
          <rect
            x={0}
            y={0}
            width={118}
            height={34}
            rx={14}
            fill="#7f1d1d"
            stroke={INK}
            strokeWidth={2.5}
          />
          <rect
            x={104}
            y={-3}
            width={22}
            height={40}
            rx={6}
            fill="#1f2937"
            stroke={INK}
            strokeWidth={2.5}
          />
          <path d="M30 6 l6 22 M62 4 l-4 26" stroke="#450a0a" strokeWidth={2} />
          <clipPath id={clip}>
            <circle cx={4} cy={17} r={21} />
          </clipPath>
          <circle cx={4} cy={17} r={21} fill="#f1f5f9" />
          {rival.avatar ? (
            <image
              href={rival.avatar}
              x={-17}
              y={-4}
              width={42}
              height={42}
              preserveAspectRatio="xMidYMid slice"
              clipPath={`url(#${clip})`}
            />
          ) : (
            <text
              x={4}
              y={25}
              textAnchor="middle"
              fontSize={20}
              fill={INK}
              style={SIGN}
            >
              {rival.manager.slice(0, 2).toUpperCase()}
            </text>
          )}
          <circle
            cx={4}
            cy={17}
            r={21}
            fill="none"
            stroke={INK}
            strokeWidth={2.5}
          />
          <rect
            x={-10}
            y={-6}
            width={28}
            height={6}
            fill="#d6d3d1"
            opacity={0.9}
            transform="rotate(-18 4 -3)"
          />
          <rect
            x={30}
            y={8}
            width={70}
            height={18}
            rx={2}
            fill="#fef08a"
            stroke={INK}
            strokeWidth={1.5}
          />
          <text
            x={65}
            y={21}
            textAnchor="middle"
            fontSize={12}
            fill={INK}
            style={SIGN}
          >
            {dummyName}
          </text>
          <text
            x={65}
            y={45}
            textAnchor="middle"
            fontSize={10}
            fill="#fef08a"
            stroke={INK}
            strokeWidth={2.5}
            paintOrder="stroke"
            style={SIGN}
          >
            {ordinal(rival.rank)} · {rec(rival)} · TACKLE HIM
          </text>
        </g>
        {/* A loose football and a toppled cone in the foreground grass */}
        <g transform="translate(410 512) rotate(-14)">
          <ellipse
            cx={0}
            cy={0}
            rx={16}
            ry={9.5}
            fill="#92400e"
            stroke={INK}
            strokeWidth={2}
          />
          <path
            d="M-6 0 H6 M-3 -2.5 V2.5 M0 -2.5 V2.5 M3 -2.5 V2.5"
            stroke="#fff"
            strokeWidth={1.3}
          />
        </g>
        <g transform="translate(905 520) rotate(72)">
          <path
            d="M-8 0 L-2 -20 L2 -20 L8 0 Z"
            fill="#f97316"
            stroke={INK}
            strokeWidth={1.8}
          />
          <rect x={-5} y={-12} width={10} height={3} fill="#fff" />
        </g>
      </>
    );
  },
};

export default room;
