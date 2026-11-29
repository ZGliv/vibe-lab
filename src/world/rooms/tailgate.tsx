import { cast, gmLook, playerLook } from "../Character";
import type { Beat, Mood, NpcSpec, RoomCtx, RoomDef, Team } from "../types";

const BEBAS = { fontFamily: "var(--font-bebas), Impact, sans-serif" };
const INK = "#0f172a";

/* ------------------------------------------------------------------ */
/* Data: every fact comes from ctx. The data decides what happens.      */
/* ------------------------------------------------------------------ */

type Variant = "wake" | "roll" | "shrug";

function analyse({ data, team }: RoomCtx) {
  const byRank = [...data.teams].sort((a, b) => a.rank - b.rank);
  const others = byRank.filter((t) => t.rosterId !== team.rosterId);
  const leader = others[0] ?? team;
  const bottom = others[others.length - 1] ?? team;
  const variant: Variant = team.streak <= -3 ? "wake" : team.streak >= 3 ? "roll" : "shrug";
  // The rival: the leader crashes a wake, the bottom team gets gloated at, neighbours argue.
  const rival =
    variant === "wake"
      ? leader
      : variant === "roll"
        ? bottom
        : (byRank.find((t) => t.rank === team.rank - 1) ?? byRank.find((t) => t.rank === team.rank + 1) ?? leader);
  const isLast = byRank[byRank.length - 1]?.rosterId === team.rosterId;
  const pool = team.players.filter((p) => p.pos !== "DEF");
  const starters = pool.filter((p) => p.starter);
  const list = starters.length ? starters : pool;
  const star = list.length ? list[team.rosterId % list.length] : undefined;
  const move = data.stories.find((s) => s.rosterId === team.rosterId && (s.added.length || s.dropped.length));
  return { variant, rival, leader, bottom, isLast, star, move };
}

const FAN_NAMES = ["Sully", "Dougie", "Meatball", "Fitzy", "Tank", "Gator", "Boomer", "Big Ange", "Ritchie", "Paulie", "Dutch", "Nicky Two-Beers"];
const fanName = (t: Team, k: number) => FAN_NAMES[(t.rosterId * 5 + k) % FAN_NAMES.length];

/** Home x for everyone. Only granny and the home fan stay on stage; the rest enter and are reset each loop. */
const X = { gm: 190, granny: 330, fanA: 500, vendor: 690, rival: 880, star: 610, security: 1010 };

/** A line the starter uses to trash his own manager, built from the team's latest real move. */
function moveLine(team: Team, move: ReturnType<typeof analyse>["move"]) {
  if (!move) return `${team.manager} hasn't touched the roster all week. Lights on, nobody home.`;
  if (move.added[0] && move.dropped[0]) return `${team.manager} cut ${move.dropped[0]} for ${move.added[0]}. I'm next. I can smell it.`;
  if (move.dropped[0]) return `${team.manager} cut ${move.dropped[0]} for nobody. Nobody! I'm sleeping in my car.`;
  return `${team.manager} added ${move.added[0]} and now everybody's looking at my locker.`;
}

/* ------------------------------------------------------------------ */
/* Cast                                                                */
/* ------------------------------------------------------------------ */

function npcs(ctx: RoomCtx): NpcSpec[] {
  const { team } = ctx;
  const { variant, rival, star, move } = analyse(ctx);
  const fanMood: Mood = variant === "roll" ? "smug" : variant === "wake" ? "sad" : "neutral";
  const a = fanName(team, 0);

  const list: NpcSpec[] = [
    {
      id: "granny",
      name: "Grandma Dot",
      role: `${team.name} season ticket holder since forever`,
      look: cast("granny"),
      x: X.granny,
      scale: 0.82,
      mood: "angry",
      behavior: "idle",
      voice: "fan",
      lines: [
        `I've buried two husbands and I'll bury ${rival.manager}'s fans too.`,
        "This cowbell has been to four fights this season. It's undefeated.",
        `${team.manager} better pray I never find the lineup screen.`,
        "Sit down, sweetie. Grandma's working.",
      ],
    },
    {
      id: "fanA",
      name: a,
      role: `${team.name} fan, works the grill`,
      look: cast("fan"),
      x: X.fanA,
      mood: fanMood,
      behavior: "idle",
      voice: "fan",
      lines:
        variant === "roll"
          ? [`${team.streak} straight. I've started signing autographs for strangers.`, `${team.manager} is a genius. I will be hearing nothing else.`, "Burgers are free for winners. That's me. I'm winners."]
          : variant === "wake"
            ? ["I'm grilling so I don't have to think.", `I painted my face for ${team.name}. It won't come off. Like the losing.`, `${team.manager} owes me a liver.`]
            : [`${team.wins}-${team.losses}. I genuinely don't know if I'm supposed to be mad.`, "I'm half-cheering. It's a new thing I'm trying.", `${rival.name} fans, stay on your side of the cooler.`],
    },
    {
      id: "vendor",
      name: "Hot Dog Hank",
      role: "Licensed? Debatable.",
      look: cast("vendor"),
      x: X.vendor,
      scale: 0.95,
      mood: "neutral",
      behavior: "pace",
      range: 40,
      speed: 18,
      voice: "janitor",
      lines: ["Hot dogs.", "Hot dogs. Same as yesterday. Literally, same ones.", "I've sold hot dogs to both sides of every fight in this lot.", "Hot dog? You look like you just watched your lineup."],
    },
    {
      id: "rival",
      name: "Chompers",
      role: `${rival.name} superfan, in a bulldog suit he won't take off`,
      look: cast("mascot"),
      x: X.rival,
      offstage: true,
      scale: 0.95,
      facing: -1,
      mood: variant === "roll" ? "sad" : "smug",
      behavior: "idle",
      voice: "janitor",
      lines: [`${rival.manager} for commissioner.`, `${team.name}? I'd boo, but I'd have to care first.`, "Is that grandma looking at me? Why is she looking at me?"],
    },
    {
      id: "gm",
      name: team.manager,
      role: `${team.name} manager, "meeting the fans"`,
      look: gmLook(team),
      x: X.gm,
      offstage: true,
      mood: variant === "roll" ? "smug" : variant === "wake" ? "panic" : "neutral",
      behavior: "idle",
      voice: "gm",
      lines: ["Great to be out here with the real fans!", "I hear you. I don't agree with you, but I hear you.", "Is that a cowbell? Why is she holding it like that?"],
    },
    {
      id: "security",
      name: "Security",
      role: "Always just arrived",
      look: cast("security"),
      x: X.security,
      offstage: true,
      facing: -1,
      mood: "neutral",
      behavior: "idle",
      voice: "bartender",
      lines: ["Nobody move.", "I'm told there was an incident. I'm here now. Incident over.", "I don't run. Running is for people who want to get there."],
    },
  ];

  if (star) {
    list.push({
      id: "star",
      name: star.name,
      role: `${team.name}, ${star.pos}`,
      look: playerLook(star, team),
      x: X.star,
      offstage: true,
      facing: -1,
      mood: variant === "roll" ? "smug" : "angry",
      behavior: "idle",
      voice: "player",
      lines: [moveLine(team, move), `I'll sign anything except a contract with ${team.manager}.`, `${team.manager} sets lineups like a drunk ordering at a drive-thru. Panicked and wrong.`],
    });
  }
  return list;
}

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

function script(ctx: RoomCtx): Beat[] {
  const { team } = ctx;
  const { variant, rival, bottom, isLast, move } = analyse(ctx);
  const m = team.manager;
  const n = Math.abs(team.streak);

  if (variant === "wake") {
    // Premise: the home fans are holding a funeral, with a grill, for the season; the leader's fans
    // crash it to gloat, and Grandma is the only one still willing to fight anybody, including the manager.
    return [
      { who: "fanA", text: `Dearly beloved. We grill today for the ${team.name} season. ${n} straight losses. Gone too soon.` },
      { who: "vendor", text: "Hot dogs. Funeral hot dogs. Same price, more crying." },
      { who: "rival", do: "enter", to: X.rival, text: `${rival.manager} sends condolences. From the top of the standings.` },
      { who: "granny", do: "shake", fx: "quake", text: "It's not dead! Nobody says dead while I'm holding a cowbell!" },
      {
        who: "rival",
        do: "cheer",
        text: isLast ? `${m} is dead last. I've seen better management at a lemonade stand.` : `${m} makes ${bottom.manager} look smart. ${bottom.manager} is LAST.`,
      },
      { who: "granny", do: "fight", with: "rival", text: "Condolences returned to sender." },
      { who: "vendor", text: "Hot dog for the guy on the ground? I'll just leave it on his chest." },
      { who: "granny", do: "walk", to: X.granny, text: "Back to the grill. Somebody flip my burgers." },
      { who: "gm", do: "enter", to: X.gm, text: "Hey folks! Just here to meet the fans, hear your thoughts—" },
      { who: "granny", do: "jump", text: `${m}. Oh, sweetie. I have thoughts.` },
      { who: "gm", do: "exit", text: "Love the passion! I'll take the rest by email!" },
      { who: "granny", do: "run", to: 120, text: "Come back and set a real lineup, you coward!" },
      { who: "security", do: "enter", to: X.security, text: "Alright, NOBODY move! ...Huh. Seems calm." },
      { who: "vendor", text: "You missed it. Hot dog?" },
      { who: "star", do: "enter", to: X.star, text: `Where's the FIRE ${m} sheet? I'm signing it twice.` },
      { who: "star", do: "exit", text: moveLine(team, move) },
      { who: "granny", do: "walk", to: X.granny, text: "Nobody touch my season. It's resting.", pause: 400 },
    ];
  }

  if (variant === "roll") {
    // Premise: the streak has made the home fans unbearable; they gloat at the last-place fans until
    // the underdog snaps, and the manager gets hoisted like a king and dropped like a bad kicker.
    return [
      { who: "fanA", do: "cheer", text: `${n} straight! I'm charging people to look at me. Five bucks a peek.` },
      { who: "rival", do: "enter", to: X.rival, text: `We're ${rival.manager} fans. We just want to eat a sad burger in peace.` },
      { who: "granny", do: "shake", text: "Peace is for winners. You get the parking lot." },
      { who: "fanA", text: `Hey! Is ${rival.manager} still setting lineups blindfolded, or is that just how it looks?` },
      { who: "rival", do: "fight", with: "fanA", text: `I've heard about your streak ${n} times today. Hear THAT.` },
      { who: "granny", do: "fight", with: "rival", text: "Nobody hits my grandson but the waiver wire." },
      { who: "gm", do: "enter", to: X.gm, text: "Hey everybody! Just here to meet the fans, real casual—" },
      { who: "fanA", do: "getup", text: "IT'S HIM!" },
      { who: "fanA", do: "run", to: 290, text: "GET HIM ON SHOULDERS!" },
      { who: "gm", do: "jump", text: "Whoa! Okay! I'm up! I'm a king!" },
      { who: "star", do: "enter", to: X.star, text: `Sure, I'll sign. "The players did this. ${m} just pressed Set Lineup."` },
      { who: "gm", do: "fall", fx: "quake", text: "I HEARD THAT— agh! Who dropped me?!" },
      { who: "fanA", text: "Sorry boss. Arms got tired. Still love you. Stay down there." },
      { who: "star", do: "exit", text: "I'm going inside before this parade turns on me too." },
      { who: "security", do: "enter", to: X.security, text: "Alright, break it up! ...Oh. Everyone's already lying down." },
      { who: "vendor", text: "Victory hot dog for the manager on the floor? Champions eat where they land." },
      { who: "fanA", do: "walk", to: X.fanA, text: `Still ${n} straight. The floor can't take that from me.` },
      { who: "granny", do: "walk", to: X.granny, text: "Back to the grill. Undefeated, like me.", pause: 400 },
    ];
  }

  // Premise: two fanbases one spot apart can't decide if this rivalry is worth caring about,
  // so Grandma decides for everyone, starting with their own manager.
  const approval = team.approval;
  return [
    { who: "fanA", text: "Are we supposed to care this year? I need to know how drunk to get." },
    { who: "vendor", text: "Hot dogs. Room temperature. Like your season." },
    { who: "rival", do: "enter", to: X.rival, text: "We're one spot apart. That's not a rivalry, it's a parking arrangement." },
    { who: "fanA", text: `${team.wins}-${team.losses}. Is that good? Somebody please tell me how to feel.` },
    { who: "rival", text: `I'll help. ${rival.manager} is smarter than ${m}. Feel that.` },
    { who: "granny", do: "shake", fx: "quake", text: "I FELT IT." },
    { who: "granny", do: "fight", with: "rival", text: "See? Now we care." },
    { who: "granny", do: "walk", to: X.granny, text: "Caring's easy. You just need a cowbell." },
    { who: "gm", do: "enter", to: X.gm, text: "Hey gang! Meet-the-fans day! So... are we happy?" },
    {
      who: "fanA",
      text: approval >= 50 ? `Your approval's ${approval}. That's a coin flip. Grandma, flip it.` : `Your approval's ${approval}. Grandma? Sic 'em.`,
    },
    { who: "granny", do: "fight", with: "gm", text: approval >= 50 ? "Tails." : "Feedback delivered." },
    { who: "gm", do: "getup" },
    { who: "gm", do: "exit", text: "Great talk! Same time next week!" },
    { who: "granny", do: "run", to: 120, text: `And bring a fucking lineup, ${m}!` },
    { who: "star", do: "enter", to: X.star, text: moveLine(team, move) },
    { who: "security", do: "enter", to: X.security, text: "Okay! Nobody fight! ...Did somebody already fight?" },
    { who: "vendor", text: "Three times. Hot dog?" },
    { who: "star", do: "exit", text: `I'll be inside, where nobody cares about ${m} either.` },
    { who: "granny", do: "walk", to: X.granny, text: "Back to the grill. I care so much right now.", pause: 400 },
  ];
}

/* ------------------------------------------------------------------ */
/* Overlays: the sheet on the canopy, a painted banner, the truck TV.  */
/* ------------------------------------------------------------------ */

/** Squeeze text into a width when it would overflow (Bebas glyphs are about 0.42em wide). */
function Fit({ x, y, size, max, fill, children }: { x: number; y: number; size: number; max: number; fill: string; children: string }) {
  const tooWide = children.length * size * 0.42 > max;
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      fontSize={size}
      fill={fill}
      style={BEBAS}
      textLength={tooWide ? max : undefined}
      lengthAdjust={tooWide ? "spacingAndGlyphs" : undefined}
    >
      {children}
    </text>
  );
}

function Background(ctx: RoomCtx) {
  const { team } = ctx;
  const { variant } = analyse(ctx);
  const mgr = team.manager.toUpperCase();
  const n = Math.abs(team.streak);
  const love = team.approval >= 65 || variant === "roll";
  const hate = team.approval < 40 || variant === "wake";
  const sheet = love ? [mgr, "FOR PRESIDENT"] : hate ? ["FIRE", mgr] : [mgr, "...FINE I GUESS"];
  const paint = love ? "#1d4ed8" : hate ? "#b91c1c" : "#374151";
  const banner = variant === "wake" ? `${n} STRAIGHT L'S` : variant === "roll" ? `${n} STRAIGHT W'S` : `${team.wins}-${team.losses} · WHO CARES`;
  const tv = variant === "wake" ? "RIP" : variant === "roll" ? "AGAIN" : "MEH";
  const tvColor = variant === "wake" ? "#f87171" : variant === "roll" ? "#4ade80" : "#e5e7eb";

  return (
    <g>
      <image href="/art/tailgate.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />

      {/* Bedsheet strung between the two flagpoles on the left: the streak, hand-painted. */}
      <g transform="rotate(-2 175 150)">
        <line x1={64} y1={118} x2={288} y2={124} stroke={INK} strokeWidth={2.5} />
        <path d="M70 120 L284 126 L282 184 Q240 176 200 186 Q150 196 110 184 Q88 178 72 186 Z" fill="#f8f5ec" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
        <Fit x={177} y={168} size={38} max={196} fill={variant === "roll" ? "#15803d" : variant === "wake" ? "#b91c1c" : "#1f2937"}>
          {banner}
        </Fit>
      </g>

      {/* Sheet tied over the canopy roof: FIRE / FOR PRESIDENT / shrug, by approval. */}
      <g transform="rotate(1.5 525 150)">
        <path d="M418 112 L632 112 L640 190 Q600 182 560 192 Q520 200 480 190 Q440 182 412 192 Z" fill="#fffdf6" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
        <Fit x={526} y={146} size={34} max={200} fill={paint}>
          {sheet[0]}
        </Fit>
        <Fit x={526} y={180} size={30} max={200} fill={paint}>
          {sheet[1]}
        </Fit>
      </g>

      {/* The TV on the truck bed: one word. */}
      <rect x={848} y={180} width={90} height={54} fill="#0b1220" />
      <text x={893} y={222} textAnchor="middle" fontSize={variant === "roll" ? 30 : 38} fill={tvColor} style={BEBAS} className={variant === "wake" ? "blink" : undefined}>
        {tv}
      </text>
    </g>
  );
}

const room: RoomDef = {
  id: "tailgate",
  name: "The Lot",
  width: 1260,
  floorY: 462,
  spawnX: 400,
  charScale: 0.88,
  doors: [
    { x: 80, to: "hub", label: "Main Street" },
    { x: 1180, to: "stadium", label: "The Stadium" },
  ],
  blurb: (ctx) => {
    const { variant, rival } = analyse(ctx);
    const { team } = ctx;
    if (variant === "wake") return `${team.name} fans are holding a wake with a grill. ${rival.name} fans crashed it. Grandma has a cowbell.`;
    if (variant === "roll") return `${team.name} fans are unbearable. ${rival.name} fans are about to snap.`;
    return `${team.name} and ${rival.name} fans are arguing about whether to care. Grandma cares.`;
  },
  npcs,
  script,
  Background,
};

export default room;
