import { cast, gmLook, playerLook } from "../Character";
import type { Beat, Mood, NpcSpec, Player, RoomCtx, RoomDef, Story, Team } from "../types";

/* ------------------------------------------------------------------ */
/* Data: every fact comes from ctx (Sleeper). The data decides what happens. */
/* ------------------------------------------------------------------ */

const BEBAS = { fontFamily: "var(--font-bebas), Impact, sans-serif" };
const INK = "#0f172a";

const lastName = (n: string) => n.split(" ").slice(1).join(" ") || n;

type Castoff = { player: Player; dropper: Team; owner: Team };

function analyse({ data, team }: RoomCtx) {
  const teams = data.teams;
  const byRank = [...teams].sort((a, b) => a.rank - b.rank);
  const byId = new Map(teams.map((t) => [t.rosterId, t]));
  const mgr = (s: Story) => byId.get(s.rosterId)?.manager ?? s.team;
  const leader = byRank[0];
  const bottom = byRank[byRank.length - 1];

  const variant: "collapse" | "roll" | "mid" = team.streak <= -3 ? "collapse" : team.streak >= 3 ? "roll" : "mid";

  const losers = teams.filter((t) => t.streak < 0).sort((a, b) => a.streak - b.streak || a.rosterId - b.rosterId);
  const winners = teams.filter((t) => t.streak > 0).sort((a, b) => b.streak - a.streak || a.rosterId - b.rosterId);
  // Who walks in drowning, who walks in buying. The followed GM takes the role when his team fits it.
  const sad = variant === "collapse" ? team : (losers.find((t) => t.rosterId !== team.rosterId) ?? bottom);
  const smug = variant === "roll" ? team : (winners.find((t) => t.rosterId !== team.rosterId && t.rosterId !== sad.rosterId) ?? leader);
  const rival =
    [byRank.find((t) => t.rank === team.rank - 1), byRank.find((t) => t.rank === team.rank + 1), ...byRank].find(
      (t) => t && t.rosterId !== team.rosterId,
    ) ?? team;
  const hated = [...teams].sort((a, b) => a.approval - b.approval || a.rosterId - b.rosterId)[0];

  const stories = data.stories;
  const mine = stories.filter((s) => s.rosterId === team.rosterId);

  // Worst move of the week: a player signed and then cut by the same team beats everything.
  let worst: { story: Story; player: string; gap: string | null } | undefined;
  for (let i = 0; i < stories.length && !worst; i++) {
    const s = stories[i];
    const p = s.dropped.find((d) => stories.slice(i + 1).some((o) => o.rosterId === s.rosterId && o.added.includes(d)));
    if (p) {
      const g = /(\d+ minutes|an hour|\d+ hours) after signing him/i.exec(s.headline);
      worst = { story: s, player: p, gap: g ? `${g[1]} after signing him` : "right after signing him" };
    }
  }
  if (!worst) {
    const s = stories.find((x) => x.dropped.length && !x.added.length) ?? stories.find((x) => x.dropped.length);
    if (s) worst = { story: s, player: s.dropped[0], gap: s.added.length ? `for ${s.added[0]}` : "for nobody" };
  }

  // A recently cut real player who is still on a roster somewhere (so we have his headshot).
  let castoff: Castoff | undefined;
  for (const s of stories) {
    const dropper = byId.get(s.rosterId);
    if (!dropper || castoff) continue;
    for (const name of s.dropped) {
      const owner = teams.find((t) => t.players.some((p) => p.name === name && p.pos !== "DEF"));
      if (owner) {
        castoff = { player: owner.players.find((p) => p.name === name && p.pos !== "DEF")!, dropper, owner };
        break;
      }
    }
  }

  return { teams, byRank, mgr, leader, bottom, variant, sad, smug, rival, hated, mine, worst, castoff };
}

/** What the bar chants at the drowning manager: the number is the joke. */
const chant = (t: Team) => (t.streak <= -2 ? `${-t.streak} STRAIGHT` : `${t.losses} LOSSES`);

const FAN_NAMES = ["Sully", "Dougie", "Meatball", "Fitzy", "Tank", "Gator", "Boomer", "Nicky Two-Beers", "Big Ange", "Ritchie", "Paulie", "Dutch"];

function fans(team: Team, rival: Team) {
  const a = FAN_NAMES[(team.rosterId * 5) % FAN_NAMES.length];
  let b = FAN_NAMES[(rival.rosterId * 5 + 3) % FAN_NAMES.length];
  if (b === a) b = FAN_NAMES[(rival.rosterId * 5 + 4) % FAN_NAMES.length];
  return { a, b };
}

/* Staging: the whole fight happens between x 160 and 960. Only fanA and the offstage cast move,
   so the loop never drifts (fanA exits and re-enters, the others reset offstage). */
const X = { door: 70, castoff: 160, sad: 260, fanA: 390, moose: 545, fanB: 700, star: 840, smug: 960, security: 1080, backDoor: 1190 };

/** A real starter on the followed team (not the castoff, not a defense), picked deterministically. */
function starOf(team: Team, castoff?: Castoff) {
  const pool = team.players.filter((p) => p.pos !== "DEF" && p.name !== castoff?.player.name);
  const starters = pool.filter((p) => p.starter);
  const list = starters.length ? starters : pool;
  return list.length ? list[team.rosterId % list.length] : undefined;
}

/* ------------------------------------------------------------------ */
/* Cast */
/* ------------------------------------------------------------------ */

function npcs(ctx: RoomCtx): NpcSpec[] {
  const { team } = ctx;
  const { variant, sad, smug, rival, castoff, hated, worst, mgr } = analyse(ctx);
  const f = fans(team, rival);
  const star = starOf(team, castoff);
  const fanMood: Mood = variant === "roll" ? "happy" : variant === "collapse" ? "panic" : "angry";

  const list: NpcSpec[] = [
    {
      id: "moose",
      name: "Moose",
      role: "Bartender",
      look: cast("bartender"),
      x: X.moose,
      scale: 1.05,
      behavior: "idle",
      voice: "bartender",
      lines: [
        worst ? `${mgr(worst.story)} cut ${worst.player} ${worst.gap}. I've had longer relationships with a bar napkin.` : "Quiet wire this week. Cowards.",
        `${hated.manager}'s face is on my dartboard. Earned it.`,
        "You want a drink or you want to talk about your roster? I only do one of those.",
        "I don't cut people off. I just stop seeing them.",
      ],
    },
    {
      id: "fanA",
      name: f.a,
      role: `${team.name} die-hard`,
      look: cast("fan"),
      x: X.fanA,
      offstage: true,
      scale: 1.03,
      mood: fanMood,
      behavior: "idle",
      voice: "fan",
      lines:
        variant === "roll"
          ? [`${team.streak} STRAIGHT! Somebody get me a bigger foam finger!`, `${team.manager} is a genius. I will hear nothing else.`, "I'm not drunk, I'm winning-streak drunk. Different thing."]
          : variant === "collapse"
            ? ["I painted my face for THIS?", "I've started rooting for the bye week.", `I'm writing ${team.manager} a letter. It's just the record, over and over.`]
            : [`${team.name}! ...anyone? No? Fine.`, "We're not good, we're not bad, we're a fucking shrug.", `${rival.name} fans, don't even look at me.`],
    },
    {
      id: "fanB",
      name: f.b,
      role: `${rival.name} die-hard`,
      look: cast("fan"),
      x: X.fanB,
      scale: 0.95,
      facing: -1,
      mood: "smug",
      behavior: "idle",
      voice: "fan",
      lines: [`${rival.manager} for commissioner. ${rival.manager} for president.`, `${team.name}? I'd boo, but I'd need to feel something first.`, `Sit down, ${f.a}.`],
    },
    {
      id: "sad",
      name: sad.manager,
      role: "drowning",
      look: gmLook(sad),
      x: X.sad,
      offstage: true,
      mood: "sad",
      behavior: "idle",
      voice: "gm",
      lines: ["Something brown. Don't say the number.", "I came here so nobody would say my record to me.", "The floor is honestly very supportive."],
    },
    {
      id: "smug",
      name: smug.manager,
      role: "buying rounds",
      look: gmLook(smug),
      x: X.smug,
      offstage: true,
      facing: -1,
      mood: "smug",
      behavior: "idle",
      voice: "gm",
      lines: ["Next round's on me. Not you.", "I don't check the waiver wire. The waiver wire checks me.", "Winning is expensive. I'm loaded."],
    },
  ];

  if (star) {
    list.push({
      id: "star",
      name: star.name,
      role: `${team.name}, ${star.pos}`,
      look: playerLook(star, team),
      x: X.star,
      facing: -1,
      mood: variant === "roll" ? "smug" : "angry",
      behavior: "idle",
      voice: "player",
      lines: [
        `${team.manager} sets lineups like he's throwing darts drunk. In here, that's literal.`,
        `I play for ${team.name}. I've never heard ${team.manager} say a correct sentence.`,
        `${smug.manager} would never start me in a flex spot. That's called respect.`,
      ],
    });
  }

  list.push({
    id: "security",
    name: "Tiny",
    role: "Security",
    look: cast("security"),
    x: X.security,
    offstage: true,
    facing: -1,
    mood: "neutral",
    behavior: "idle",
    voice: "coach",
    lines: ["Back door's that way. You'll be using it.", `I've thrown ${f.a} out more times than ${sad.manager} has lost.`, "I don't watch football. I watch hands."],
  });

  if (castoff) {
    const { player, dropper, owner } = castoff;
    list.push({
      id: "castoff",
      name: player.name,
      role: `cut by ${dropper.manager}`,
      look: playerLook(player, dropper),
      x: X.castoff,
      offstage: true,
      mood: "angry",
      behavior: "idle",
      voice: "player",
      lines: [
        `${dropper.manager} cut me. I found out from the TV in this bar.`,
        owner.rosterId === dropper.rosterId ? `Then ${dropper.manager} signed me back. Toxic.` : `${owner.manager} picked me up. Who's the dumbass now, ${dropper.manager}?`,
        "Drop me again. I dare you. I come back on waivers like a rash.",
      ],
    });
  }
  return list;
}

/* ------------------------------------------------------------------ */
/* The scene: loops forever. It opens with the fan barging back in after being thrown out,
   and ends with him thrown out again, so any point is a fine place to walk in. */
/* ------------------------------------------------------------------ */

function script(ctx: RoomCtx): Beat[] {
  const { team } = ctx;
  const { variant, sad, smug, rival, castoff, mine } = analyse(ctx);
  const f = fans(team, rival);
  const C = chant(sad);
  const S = sad.manager;
  const W = smug.manager;
  const T = team.manager;
  const b: Beat[] = [];

  // The castoff walks in looking for a job and trashes the GM who cut him.
  const castoffIn = (): Beat[] => {
    if (!castoff) return [];
    const d = castoff.dropper;
    const text =
      d.rosterId === sad.rosterId
        ? `Anybody hiring? ${S} cut me. ...Oh. Hey, ${S}. You look comfortable.`
        : d.rosterId === team.rosterId
          ? `Anybody hiring? ${T} cut me. Best thing that ever happened to me.`
          : `Anybody hiring? ${d.manager} cut me. I can carry drinks. I can't carry ${d.manager}.`;
    return [{ who: "castoff", do: "enter", to: X.castoff, text }];
  };

  // Security escorts the cut-off fan out the back door into the alley.
  const throwOut = (last: string): Beat[] => [
    { who: "security", do: "enter", to: X.security, text: "Back door. Now." },
    { who: "fanA", do: "run", to: X.backDoor - 60, text: last, fx: "quake" },
    { who: "fanA", do: "exit" },
    { who: "security", do: "exit", text: "And stay out. Again." },
  ];

  if (variant === "collapse") {
    // Premise: the die-hard swears he will NEVER turn on his GM; he chants at him, then decks him.
    b.push({ who: "fanA", do: "enter", text: `I'm back. And I will NEVER turn on ${T}. Never.` });
    b.push({ who: "fanB", text: `He's lost ${-team.streak} straight.` });
    b.push({ who: "star", text: "And I start for him every week. Bench me. I want my name off this." });
    b.push({ who: "sad", do: "enter", text: "Moose. Something brown. Don't say the number." });
    b.push({ who: "fanB", do: "cheer", text: `${C}! ${C}!` });
    b.push({ who: "fanA", do: "jump", text: `${C}! ${C}! ...What? It's catchy.` });
    b.push({ who: "smug", do: "enter", text: "Round's on me! Not for him." });
    b.push({ who: "fanB", text: `${W} runs a team. Yours runs a yard sale.` });
    b.push({ who: "sad", text: "...He's got a point, honestly.", pause: 300 });
    b.push({ who: "fanA", do: "fight", with: "sad", text: "I said I'd never turn on you. I never said I wouldn't HIT you." });
    b.push(...castoffIn());
    b.push({ who: "moose", text: `${f.a}. You decked your own GM. You're cut off.` });
    b.push(...throwOut("You can't cut me! I'm a die-hard!"));
    b.push({ who: "castoff", do: "exit", text: "He'll be back. They always come back. Ask me." });
    b.push({ who: "smug", text: `Moose, put ${S}'s drink on my tab. ...Kidding. Put it on his.` });
    b.push({ who: "sad", do: "getup", text: "Same booth tomorrow, Moose." });
    b.push({ who: "sad", do: "exit" });
  } else if (variant === "roll") {
    // Premise: the winning fan taunts the drowning GM until the loser finally gets a W: on the fan's face.
    b.push({ who: "fanA", do: "enter", text: `I'm back! ${team.streak} STRAIGHT! Moose, every TV in here: ${team.name}!` });
    b.push({ who: "moose", text: "You got thrown out ten minutes ago." });
    b.push({ who: "star", text: `${team.streak} straight and ${T} still texts me lineup advice. Shut up, ${T}.` });
    b.push({ who: "sad", do: "enter", text: "Moose. Something strong. Keep that guy away from me." });
    b.push({ who: "fanA", do: "jump", text: `Hey ${S}! ${C}! ${C}!` });
    b.push({ who: "fanB", do: "cheer", text: `...Okay, that's funny. ${C}!` });
    b.push({ who: "smug", do: "enter", text: "Round's on me! Winning is expensive and I am LOADED." });
    b.push({ who: "fanA", do: "cheer", text: `THAT'S MY GM! ${T}! I'd give you a kidney!` });
    b.push({ who: "smug", text: "Who is this guy? Moose, he's not with me." });
    b.push({ who: "sad", do: "fight", with: "fanA", text: "That's my first W in weeks." });
    b.push({ who: "fanB", do: "cheer", text: `${S}! ${S}! ${S}!` });
    b.push(...castoffIn());
    b.push({ who: "moose", text: `${f.a}. You're cut off.` });
    b.push({ who: "fanA", do: "getup", text: "For WHAT? We're WINNING!" });
    b.push(...throwOut(`I love you, ${T}!`));
    b.push({ who: "castoff", do: "exit", text: "He'll be back. They always come back. Ask me." });
    b.push({ who: "sad", do: "exit", text: "Best night of my whole season." });
    b.push({ who: "smug", text: "Moose. Who was the kidney guy?", pause: 400 });
  } else {
    // Premise: the fan of a forgettable team tries everything to get noticed, a fistfight included, and nobody knows who he is.
    const busy = mine.length >= 2 && mine[0].added[0] && mine[0].dropped[0] ? mine[0] : null;
    b.push({ who: "fanA", do: "enter", text: `I'm back! Big night for ${team.name}, everybody!` });
    b.push({ who: "moose", text: "Who?" });
    b.push({ who: "star", text: `I start for ${team.name} and I couldn't pick ${T} out of a lineup.` });
    b.push({ who: "sad", do: "enter", text: "Moose. Pour me something. Don't say the number." });
    b.push({ who: "fanB", do: "cheer", text: `${C}! ${C}!` });
    b.push({ who: "fanA", do: "cheer", text: "See? THAT'S passion! Why can't we suck like that?" });
    b.push({ who: "smug", do: "enter", text: "Round on me, everybody! ...You, I don't know." });
    b.push({ who: "fanA", do: "jump", text: `I'm a ${team.name} fan!` });
    b.push({ who: "smug", text: "Moose, is that a team?" });
    b.push({ who: "moose", text: "Technically." });
    if (busy) b.push({ who: "fanA", do: "shake", text: `We signed ${busy.added[0]}! We cut ${busy.dropped[0]}! I can't keep up and I'm the FAN!` });
    b.push({ who: "fanA", do: "fight", with: "sad", text: "NOW you'll remember me!" });
    b.push(...castoffIn());
    b.push({ who: "moose", text: `${f.a}, you're cut off. For being sad in a boring way.` });
    b.push(...throwOut("You'll remember me! ...Will you remember me?"));
    b.push({ who: "castoff", do: "exit", text: "Never heard of him." });
    b.push({ who: "sad", do: "getup", text: "Who hit me?" });
    b.push({ who: "smug", text: "Nobody. Literally nobody." });
    b.push({ who: "sad", do: "exit", text: "Same booth tomorrow, Moose." });
  }
  return b;
}

/* ------------------------------------------------------------------ */
/* Overlays: hanging TV, chalkboard, dartboard. That's it. */
/* ------------------------------------------------------------------ */

function Fit({ x, y, size, max, fill, children, anchor = "middle" }: { x: number; y: number; size: number; max: number; fill: string; children: string; anchor?: "start" | "middle" | "end" }) {
  const est = children.length * size * 0.45;
  return (
    <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} style={BEBAS} textLength={est > max ? max : undefined} lengthAdjust="spacingAndGlyphs">
      {children}
    </text>
  );
}

function Background(ctx: RoomCtx) {
  const { team } = ctx;
  const { worst, mgr, hated, variant, castoff } = analyse(ctx);

  const tvMain = worst ? `${mgr(worst.story)} cut ${lastName(worst.player)}`.toUpperCase() : "NOBODY MOVED";
  const tvSub = worst ? (worst.gap ?? "").toUpperCase() : "COWARDS, ALL OF THEM";

  const drink1 = variant === "collapse" ? `The ${-team.streak}-Game Skid` : variant === "roll" ? `The ${team.streak}-Game Heater` : `The ${team.wins}-${team.losses} Shrug`;
  const cutName = worst?.player ?? castoff?.player.name;
  const drink2 = cutName ? `The ${lastName(cutName)} Sour` : "The Quiet Wire";

  return (
    <>
      <image href="/art/bar.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />

      {/* Hanging TV over the bar: the worst move of the week, one big line */}
      <g>
        <line x1={500} y1={70} x2={500} y2={130} stroke={INK} strokeWidth={4} />
        <line x1={640} y1={70} x2={640} y2={130} stroke={INK} strokeWidth={4} />
        <rect x={418} y={126} width={304} height={82} rx={6} fill="#111827" stroke={INK} strokeWidth={4} />
        <rect x={425} y={132} width={290} height={70} fill="#3b0a0a" />
        <rect x={425} y={132} width={290} height={20} fill="#dc2626" />
        <text className="blink" x={570} y={148} fontSize={18} fill="#fff" textAnchor="middle" style={BEBAS}>
          WORST MOVE OF THE WEEK
        </text>
        <Fit x={570} y={180} size={30} max={278} fill="#fde68a">{tvMain}</Fit>
        <Fit x={570} y={198} size={17} max={278} fill="#fca5a5">{tvSub}</Fit>
      </g>

      {/* Chalkboard: two drinks, big chalk */}
      <g transform="rotate(-2 205 170)">
        <line x1={205} y1={92} x2={150} y2={110} stroke={INK} strokeWidth={1.5} />
        <line x1={205} y1={92} x2={260} y2={110} stroke={INK} strokeWidth={1.5} />
        <circle cx={205} cy={92} r={3} fill="#a16207" stroke={INK} strokeWidth={1} />
        <rect x={112} y={104} width={186} height={136} rx={3} fill="#7c4a1e" stroke={INK} strokeWidth={3} />
        <rect x={119} y={111} width={172} height={122} fill="#1c2b24" stroke={INK} strokeWidth={1.5} />
        <text x={205} y={138} fontSize={24} fill="#fef9c3" textAnchor="middle" style={BEBAS}>
          TONIGHT&apos;S SPECIALS
        </text>
        <Fit x={205} y={176} size={28} max={162} fill="#f9a8d4">{drink1.toUpperCase()}</Fit>
        <Fit x={205} y={216} size={28} max={162} fill="#93c5fd">{drink2.toUpperCase()}</Fit>
      </g>

      {/* Dartboard: lowest-approval manager's face */}
      <g>
        <clipPath id="bar-dart">
          <circle cx={1019} cy={150} r={22} />
        </clipPath>
        <circle cx={1019} cy={150} r={23} fill="#f8fafc" stroke={INK} strokeWidth={2} />
        {hated.avatar ? (
          <image href={hated.avatar} x={997} y={128} width={44} height={44} preserveAspectRatio="xMidYMid slice" clipPath="url(#bar-dart)" />
        ) : (
          <text x={1019} y={160} fontSize={26} fill="#64748b" textAnchor="middle" style={BEBAS}>?</text>
        )}
        <circle cx={1019} cy={150} r={23} fill="none" stroke={INK} strokeWidth={2} />
        {[
          [1012, 144, -20],
          [1027, 152, 10],
          [1017, 159, 35],
        ].map(([dx, dy, rot], i) => (
          <g key={i} transform={`translate(${dx} ${dy}) rotate(${rot})`}>
            <circle cx={0} cy={0} r={1.4} fill={INK} />
            <rect x={0} y={-1.4} width={13} height={2.8} fill="#e5e7eb" stroke={INK} strokeWidth={0.8} />
            <path d="M10 -1 l7 -6 l2 0 l-3 7 z M10 1 l7 6 l2 0 l-3 -7 z" fill="#ef4444" stroke={INK} strokeWidth={0.8} />
          </g>
        ))}
        <rect x={956} y={184} width={126} height={28} rx={3} fill="#dc2626" stroke={INK} strokeWidth={2} />
        <Fit x={1019} y={206} size={24} max={118} fill="#fff">{`${hated.manager.toUpperCase()} ${hated.approval}%`}</Fit>
      </g>
    </>
  );
}

const room: RoomDef = {
  id: "bar",
  name: "The Waiver Wire",
  width: 1260,
  floorY: 470,
  spawnX: 420,
  doors: [
    { x: X.door, to: "hub", label: "Main Street" },
    { x: X.backDoor, to: "alley", label: "Back Alley" },
  ],
  blurb: (ctx) => {
    const { sad, smug } = analyse(ctx);
    return `Bar fight in progress: ${sad.manager} is drowning, ${smug.manager} is buying rounds, and a ${ctx.team.name} fan keeps getting thrown out.`;
  },
  npcs,
  script,
  Background,
};

export default room;
