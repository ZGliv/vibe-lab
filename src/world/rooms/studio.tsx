import { cast, gmLook, playerLook } from "../Character";
import type { Beat, NpcSpec, RoomCtx, RoomDef, Story, Team } from "../types";

/* ---------- data helpers (pure, deterministic) ---------- */

const BEBAS = { fontFamily: "var(--font-bebas), Impact, sans-serif" };
const INK = "#0f172a";

const ord = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};
const streakTag = (s: number) => (s > 0 ? `W${s}` : s < 0 ? `L${-s}` : "—");

function wrap(text: string, max: number) {
  const out: string[] = [];
  let cur = "";
  for (const w of text.split(/\s+/)) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= max) cur += " " + w;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  return out;
}

type Variant = "collapse" | "frenzy" | "roll" | "meh";

function show({ data, team: T }: RoomCtx) {
  const teams = data.teams;
  const N = teams.length;
  const byRank = [...teams].sort((a, b) => a.rank - b.rank);
  const leader = byRank[0];
  const second = byRank[1] ?? byRank[0];
  const byPoints = [...teams].sort((a, b) => b.points - a.points);
  const ptsRank = (t: Team) => byPoints.findIndex((x) => x.rosterId === t.rosterId) + 1;
  // the league's biggest disaster: worst losing streak, then lowest approval
  const disaster = [...teams].sort((a, b) => a.streak - b.streak || a.approval - b.approval || b.rank - a.rank)[0];
  const tStories = data.stories.filter((s) => s.rosterId === T.rosterId);
  const story: Story | undefined = tStories[0];
  const named = !!story && (story.added.length > 0 || story.dropped.length > 0);
  const newestInLeague = !!story && data.stories[0]?.id === story.id;
  const isLeader = T.rosterId === leader.rosterId;

  let variant: Variant;
  if (!isLeader && (T.streak <= -3 || T.rank > N - 3)) variant = "collapse";
  else if (named && (T.moves >= 3 || newestInLeague)) variant = "frenzy";
  else if (isLeader || T.rank <= 3 || T.streak >= 3) variant = "roll";
  else variant = "meh";

  // If the visitor follows the leader, the uninvited guest is whoever is in second.
  const guest = isLeader ? second : leader;
  const bench = T.players.find((p) => !p.starter && p.pos !== "DEF");
  const starters = T.players.filter((p) => p.starter && p.pos !== "DEF");
  // the player who storms on to trash his own manager: a benched guy if there is one, else a starter
  const grump = bench ?? starters[T.rosterId % Math.max(1, starters.length)];
  const starter = grump ? starters.find((p) => p.pos === grump.pos && p.id !== grump.id) : undefined;
  return { N, leader, second, ptsRank, disaster, story, variant, guest, isLeader, bench, grump, starter };
}

/* ---------- the scene ---------- */

// Stage marks (room x). Rick and Kevin hold the desk; the hot seat is between them.
const RICK = 470;
const KEVIN = 730;
const HOT = 600;
const SAL = 330;
const DEB = 880;
const GUS = 225;
const GRUMP = 960;

function scene(ctx: RoomCtx): Beat[] {
  const { team: T } = ctx;
  const S = show(ctx);
  const { disaster: D, guest: G, story: st } = S;
  const A = st?.added[0];
  const X = st?.dropped[0];
  const b: Beat[] = [];
  const beat = (x: Beat) => b.push(x);
  let floored = "Sal"; // who besides the guest is on the floor when the janitor arrives
  let guestTo = HOT;
  let gusTo = GUS;

  if (S.variant === "collapse") {
    // PREMISE: Rick stages a live on-air INTERVENTION for the collapsing manager, who keeps trying to escape.
    beat({ who: "rick", do: "shake", fx: "quake", text: T.streak < 0 ? `We're STILL on ${T.name}, because they lost AGAIN. Kevin. How many?` : `We're STILL on ${T.name}, rotting in ${ord(T.rank)} place. Kevin?` });
    beat({ who: "kevin", text: T.streak < 0 ? `${-T.streak}. In a row.` : `${ord(T.rank)} of ${S.N}. There is no ${ord(S.N + 1)}.`, pause: 500 });
    beat({ who: "rick", text: `That's not a slump, that's a lifestyle. GET ${T.manager.toUpperCase()} OUT HERE.` });
    beat({ who: "producer", do: "enter", to: SAL, text: "Found them hiding under the snack table, Rick. Dragging them in now." });
    beat({ who: "gm", do: "enter", to: HOT, text: "I was told this was a podcast." });
    beat({ who: "rick", do: "jump", text: `This is an INTERVENTION, ${T.manager}. Kevin, read the letter.` });
    beat({
      who: "kevin",
      text: X ? `"Dear ${T.manager}. You dropped ${X}. Even ${X} saw this coming."` : A ? `"Dear ${T.manager}. Picking up ${A} is not a plan. Love, everyone."` : `"Dear ${T.manager}. You haven't made a move in a week. Blink if you're alive."`,
    });
    beat({ who: "gm", do: "exit", text: "Nope." });
    beat({ who: "deb", do: "enter", to: DEB, text: D.rosterId === T.rosterId ? `Rick, ${T.manager} just sprinted past me. Fans are chasing with a moving truck.` : `Rick, ${T.manager} just sprinted past me. Still not the worst: that's ${D.manager}.` });
    beat({ who: "producer", do: "fall", text: `Approval just came in. ${T.approval} percent.`, pause: 700 });
  } else if (S.variant === "frenzy") {
    // PREMISE: the manager keeps making roster moves on their phone DURING the interview about making too many moves.
    beat({ who: "rick", do: "shake", fx: "quake", text: `Breaking news, same as every week: ${T.manager} made ANOTHER move.` });
    beat({ who: "kevin", text: T.moves >= 2 ? `${T.moves} this week. I've stopped feeling things.` : "Newest move in the entire league. The ink is wet." });
    beat({ who: "rick", text: "Get them out here before they waive the desk." });
    beat({ who: "gm", do: "enter", to: HOT, text: "Make it quick, Rick, I'm on the wire." });
    beat({ who: "rick", text: A ? `WHY did you pick up ${A}?` : `WHY did you cut ${X}?` });
    beat({ who: "gm", do: "spin", text: A ? `Because ${A} is a VIBE, Rick. You wouldn't get it.` : "Because the button felt nice, Rick." });
    beat({ who: "kevin", text: X ? `${X} found out from the chyron. Like the rest of us.` : "They didn't even drop anybody. They just like the button." });
    beat({ who: "producer", do: "enter", to: SAL, text: `Rick! ${T.manager} just put in ANOTHER claim. During your question.` });
    beat({ who: "rick", do: "jump", fx: "quake", text: "PUT. THE PHONE. DOWN." });
    beat({ who: "gm", do: "exit", text: "Sorry, waivers clear in ten minutes!" });
    beat({ who: "producer", do: "fall", text: "I need to lie down. On the floor. Right now.", pause: 700 });
  } else if (S.variant === "roll") {
    // PREMISE: Rick tries to say ONE nice thing about a winning team and physically cannot (rule of three).
    beat({ who: "rick", text: `New segment. I say something NICE about ${T.name}. ${T.manager}, get out here.` });
    beat({ who: "kevin", text: "He's been practicing in a mirror. The mirror quit." });
    beat({ who: "gm", do: "enter", to: HOT, text: "Thank you, Rick. Honestly? It's all about process." });
    beat({ who: "gm", do: "cheer", text: S.isLeader ? "FIRST PLACE, BABY!" : T.streak >= 2 ? `${T.streak} STRAIGHT, BABY!` : `${ord(T.rank).toUpperCase()} PLACE, BABY!` });
    beat({ who: "rick", text: "You are a talented... a gifted... LUCKY SON OF A BITCH." });
    beat({ who: "producer", do: "enter", to: SAL, text: 'Rick. Just read the card. It says "congratulations."' });
    beat({ who: "rick", do: "shake", text: S.bench ? `Con... grat... YOU HAVE ${S.bench.name.toUpperCase()} ON YOUR BENCH!` : "Con... grat... YOUR BENCH IS EMPTY!" });
    const pr = S.ptsRank(T);
    const luck = pr > T.rank;
    beat({ who: "kevin", text: luck ? `For the record, they're ${ord(pr)} in points. The wins are luck.` : `For the record, they're ${ord(pr)} in points. It's real. I'm sorry.` });
    beat({ who: "rick", do: "jump", fx: "quake", text: luck ? "LUCK! I KNEW IT! I'M FREE!" : "THEN I HATE MATH!" });
    beat({ who: "gm", do: "exit", text: "I'm gonna go celebrate somewhere that isn't here." });
    beat({ who: "producer", do: "fall", text: "Legal says that almost counted as a compliment.", pause: 700 });
  } else {
    // PREMISE: the followed team is so mediocre nobody notices the manager standing right there; they faint from neglect.
    floored = T.manager;
    guestTo = HOT + 50;
    gusTo = HOT - 110;
    beat({ who: "rick", text: "Moving on. A team so mediocre I forgot to hate them. Kevin, who is it?" });
    beat({ who: "kevin", text: `${T.name}. ${ord(T.rank)} place. Of course.` });
    beat({ who: "rick", text: "Never heard of them. DEB! Give me a team that's actually dying!" });
    beat({ who: "deb", do: "enter", to: DEB, text: `Rick, I'm with ${D.name} fans. Official status: "${D.status}"` });
    beat({ who: "gm", do: "enter", to: HOT, text: `Hi! ${T.manager}! ${T.name}! I'm right here!` });
    beat({ who: "rick", text: "Deb, how bad is it over there?" });
    beat({ who: "deb", text: D.streak < 0 ? `${-D.streak} straight losses. They're selling the goalposts for scrap.` : `${D.approval} percent approval. They're selling the goalposts for scrap.` });
    beat({ who: "gm", do: "jump", text: A ? `I picked up ${A} this week! Anybody? ANYBODY?` : "I set a lineup! On time! Anybody? ANYBODY?" });
    beat({ who: "kevin", text: "Does anyone else hear a faint whining?" });
    beat({ who: "deb", do: "exit", text: "Back to you, Rick." });
    beat({ who: "gm", do: "fall", text: "I'm just gonna lie down.", pause: 700 });
  }

  // BUTTON (all variants): the cruising team strolls in uninvited and gets decked by Rick, one of the
  // followed team's own players storms on to trash his manager, the janitor mops around the bodies,
  // and Rick walks back to the desk, which flows straight back into the top of the loop.
  const leaderGuest = G.rosterId === S.leader.rosterId;
  beat({
    who: "guest",
    do: "enter",
    to: guestTo,
    text: leaderGuest
      ? D.rosterId === T.rosterId
        ? `Don't get up. ${G.manager}, first place. Just here to watch ${T.manager} melt.`
        : `Don't get up. ${G.manager}, first place. Somebody check on ${D.manager}, they look dead.`
      : `${G.manager}, second place. I'm here to watch ${T.manager} choke. Up close.`,
  });
  beat({ who: "rick", do: "fight", with: "guest", text: "NOBODY. INVITED. YOU." });
  const P = S.grump;
  if (P) {
    const benched = !P.starter;
    beat({
      who: "grump",
      do: "enter",
      to: GRUMP,
      text: benched
        ? `${T.manager} benched me${S.starter ? ` for ${S.starter.name}` : ""}. Fire this dumbass. On air. Now.`
        : `${T.manager} starts me every week and STILL finds a way to lose. Fire this dumbass.`,
    });
    beat({ who: "grump", do: "shake", text: benched ? "I've been on that bench so long it has my name on it." : `I'd ask for a trade, but ${T.manager} would trade me for a kicker.` });
  }
  beat({ who: "janitor", do: "enter", to: gusTo, text: `${floored} and ${G.manager}, both on my floor. I'll mop around them.` });
  beat({ who: "kevin", text: "Rick. We're still live." });
  beat({ who: "rick", do: "walk", to: RICK, text: "We're ALWAYS live. Where was I. Right.", pause: 400 });
  return b;
}

/* ---------- the people ---------- */

function people(ctx: RoomCtx): NpcSpec[] {
  const { team: T } = ctx;
  const S = show(ctx);
  const { disaster: D, guest: G, leader: L } = S;
  const panic = S.variant === "collapse" || S.variant === "frenzy";

  return [
    {
      id: "rick",
      name: "Rick",
      role: "Host",
      look: cast("rick"),
      x: RICK,
      voice: "rick",
      mood: "angry",
      lines: [
        `${D.name}, ${streakTag(D.streak)}! I've screamed so much my doctor sent a cease and desist!`,
        `${T.manager}, ${T.wins}-${T.losses} is not a record, it's a confession!`,
        `${L.manager} in first. I'd rather eat the desk.`,
        "Don't touch me, I'm LIVE. I haven't been off-air since August.",
      ],
    },
    {
      id: "kevin",
      name: "Kevin",
      role: "Analytics",
      look: cast("kevin"),
      x: KEVIN,
      facing: -1,
      voice: "kevin",
      mood: "neutral",
      lines: [
        `${T.name}: ${ord(S.ptsRank(T))} in points. I feel nothing.`,
        "Rick asked me to 'bring the energy'. I brought a spreadsheet.",
        "I smiled once. The model flagged it as an outlier.",
      ],
    },
    {
      id: "producer",
      name: "Sal",
      role: "Floor producer",
      look: cast("reporter"),
      x: SAL,
      scale: 0.96,
      offstage: true,
      voice: "reporter",
      mood: "panic",
      lines: [
        "We have a sponsor. Rick has never once read it. They're suing.",
        "Legal wants Rick to stop saying 'fuck'. Rick read the memo on air. Twice.",
        "Sweat? No. This is studio humidity. Shut up.",
      ],
    },
    {
      id: "gm",
      name: T.manager,
      role: "In the hot seat",
      look: gmLook(T),
      x: HOT,
      offstage: true,
      voice: "gm",
      mood: panic ? "panic" : S.variant === "roll" ? "happy" : "sad",
      lines: [
        `I'm ${T.wins}-${T.losses}. How bad can it be? ...Don't answer that.`,
        `${T.approval} percent approval. My own fans boo my avatar.`,
        "Is there a back door? Is that the Press Room? Oh god, that's worse.",
      ],
    },
    {
      id: "deb",
      name: "Deb",
      role: "'Live from the stadium'",
      look: cast("deb"),
      x: DEB,
      facing: -1,
      offstage: true,
      voice: "deb",
      mood: "neutral",
      lines: [
        "I'm 'live from the stadium'. The stadium is a poster of a stadium.",
        `The vibe around ${T.name}: "${T.status}"`,
        "Rick, I can hear you. We're in the same room. Stop yelling.",
      ],
    },
    {
      id: "guest",
      name: G.manager,
      role: G.rosterId === L.rosterId ? "Uninvited · 1st place" : "Uninvited · 2nd place",
      look: gmLook(G),
      x: HOT,
      facing: -1,
      offstage: true,
      voice: "gm",
      mood: "smug",
      lines: [
        `${G.wins}-${G.losses}. I'd sign autographs but you'd just sell them.`,
        `${D.manager} asked me for advice. I said 'no'. That WAS the advice.`,
        `Is this the green room, or is this ${ord(T.rank)}-place hospitality?`,
      ],
    },
    ...(S.grump
      ? [
          {
            id: "grump",
            name: S.grump.name,
            role: S.grump.starter ? `Starts for ${T.name}` : `Benched by ${T.manager}`,
            look: playerLook(S.grump, T),
            x: GRUMP,
            facing: -1 as const,
            offstage: true,
            voice: "player" as const,
            mood: "angry" as const,
            lines: [
              S.grump.starter ? `${T.manager} starts me and then makes every other decision wrong.` : `Benched. Again. By ${T.manager}. Of all people.`,
              `${T.wins}-${T.losses}. Don't look at me. Look at the guy setting the lineup.`,
              `Tell ${T.manager} I said this live: dumbass.`,
            ],
          },
        ]
      : []),
    {
      id: "janitor",
      name: "Gus",
      role: "Janitor",
      look: cast("janitor"),
      x: GUS,
      scale: 0.95,
      offstage: true,
      voice: "janitor",
      mood: "sad",
      lines: [
        "Same coffee stain. Same screaming. Every week.",
        "That plant's been dying since week one. Most honest thing in the building.",
        "The ON AIR light never turns off. I asked. They said 'never'.",
      ],
    },
  ];
}

/* ---------- the wall: one headline, two big numbers ---------- */

const VERDICT: Record<Variant, string> = {
  collapse: "IN FREEFALL",
  frenzy: "PANIC BUYING",
  roll: "CAN'T STOP WINNING",
  meh: "STILL EXIST, REPORTEDLY",
};

function Panel({ x, y, w, h, label, value, color }: { x: number; y: number; w: number; h: number; label: string; value: string; color: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="#0b1530" opacity={0.92} />
      <text x={x + w / 2} y={y + 25} textAnchor="middle" fontSize={22} fill="#93c5fd" style={BEBAS}>{label}</text>
      <text x={x + w / 2} y={y + h - 9} textAnchor="middle" fontSize={h - 40} fill={color} style={BEBAS}>{value}</text>
    </g>
  );
}

function Background(ctx: RoomCtx) {
  const { team: T } = ctx;
  const S = show(ctx);
  const name = T.name.toUpperCase();
  const nameLines = name.length <= 14 ? [name] : wrap(name, 15).slice(0, 2);
  const nameSize = nameLines.length === 1 ? 36 : 28;
  const left =
    S.variant === "collapse"
      ? { label: T.streak < 0 ? "STREAK" : "RANK", value: T.streak < 0 ? streakTag(T.streak) : ord(T.rank).toUpperCase() }
      : S.variant === "frenzy"
        ? { label: "MOVES", value: String(T.moves) }
        : S.variant === "roll"
          ? { label: "RECORD", value: `${T.wins}-${T.losses}` }
          : { label: "RANK", value: ord(T.rank).toUpperCase() };
  const aprColor = T.approval < 35 ? "#f87171" : T.approval > 65 ? "#4ade80" : "#fde047";

  return (
    <>
      <image href="/art/studio.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />

      {/* ON AIR light on the left pillar */}
      <g>
        <rect x={179} y={146} width={66} height={34} rx={5} fill="#1e0b0b" stroke={INK} strokeWidth={3} />
        <rect className="blink" x={183} y={150} width={58} height={26} rx={3} fill="#ef4444" />
        <text x={212} y={171} textAnchor="middle" fontSize={23} fill="#fff7ed" style={BEBAS}>ON AIR</text>
      </g>

      {/* hero: the big centre screen */}
      <g>
        <clipPath id="studio-main">
          <rect x={521} y={89} width={236} height={131} />
        </clipPath>
        <g clipPath="url(#studio-main)">
          <rect x={521} y={89} width={236} height={131} fill="#0b1530" opacity={0.92} />
          <rect x={521} y={89} width={236} height={30} fill="#dc2626" />
          <text className="blink" x={639} y={112} textAnchor="middle" fontSize={24} fill="#fff" style={BEBAS}>● BREAKING ●</text>
          {nameLines.map((l, i) => (
            <text key={i} x={639} y={152 + i * 28 - (nameLines.length === 1 ? 2 : 6)} textAnchor="middle" fontSize={nameSize} fill="#fff" style={BEBAS}>{l}</text>
          ))}
          <text x={639} y={210} textAnchor="middle" fontSize={26} fill="#fde047" style={BEBAS}>{VERDICT[S.variant]}</text>
        </g>
      </g>

      {/* two big numbers on the red side screens */}
      <Panel x={392} y={149} w={113} h={80} label={left.label} value={left.value} color="#fff" />
      <Panel x={772} y={89} w={115} h={80} label="APPROVAL" value={`${T.approval}%`} color={aprColor} />
    </>
  );
}

const room: RoomDef = {
  id: "studio",
  name: "LJR Studios",
  width: 1260,
  floorY: 475,
  spawnX: 1060,
  doors: [
    { x: 80, to: "hub", label: "Main Street" },
    { x: 1195, to: "press", label: "Press Room" },
  ],
  blurb: (ctx) => {
    const S = show(ctx);
    return `ON AIR: Rick is screaming about ${S.disaster.name} (${streakTag(S.disaster.streak)}). ${ctx.team.manager} is up next and sweating.`;
  },
  npcs: people,
  script: scene,
  Background,
};

export default room;
