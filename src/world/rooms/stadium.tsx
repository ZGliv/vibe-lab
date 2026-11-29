import "./stadium.css";
import { Character, cast, gmLook, playerLook, teamHue } from "../Character";
import type { Mood, NpcSpec, Player, RoomCtx, RoomDef, Story, Team } from "../types";

/* ------------------------------------------------------------------ */
/* Reading the real situation                                          */
/* ------------------------------------------------------------------ */

type Tier = "collapse" | "mid" | "dynasty";

const SIGN = { fontFamily: "var(--font-bebas), Impact, sans-serif" } as const;
const INK = "#0f172a";

const uniq = (xs: string[]) => [...new Set(xs)];
const rec = (t: Team) => `${t.wins}-${t.losses}`;
const streakTag = (s: number) => (s > 0 ? `W${s}` : s < 0 ? `L${-s}` : "—");

function read({ data, team }: RoomCtx) {
  const n = data.teams.length;
  const s = team.streak;
  const tier: Tier = team.effects.protest ? "collapse" : team.effects.bunting ? "dynasty" : "mid";
  const byRank = [...data.teams].sort((a, b) => a.rank - b.rank);
  const leader = byRank[0];
  const bottom = byRank[n - 1];
  // Visiting rival: the team one spot above in the standings (or below, for the leader).
  const rival = byRank.find((t) => t.rank === team.rank - 1) ?? byRank.find((t) => t.rank === team.rank + 1) ?? null;
  const mine: Story[] = data.stories.filter((st) => st.rosterId === team.rosterId);
  const latest = mine[0] ?? null;
  const added = uniq(mine.flatMap((st) => st.added));
  const dropped = uniq(mine.flatMap((st) => st.dropped));
  const skill = team.players.filter((p) => p.pos !== "DEF");
  const starters = [...skill.filter((p) => p.starter), ...skill.filter((p) => !p.starter)].slice(0, 3);
  const hottest = [...data.teams].sort((a, b) => b.streak - a.streak)[0];
  const coldest = [...data.teams].sort((a, b) => a.streak - b.streak)[0];
  const busiest = [...data.teams].sort((a, b) => b.moves - a.moves)[0];
  return { n, s, L: -s, tier, leader, bottom, rival, mine, latest, added, dropped, starters, hottest, coldest, busiest };
}

/* ------------------------------------------------------------------ */
/* Characters                                                          */
/* ------------------------------------------------------------------ */

function playerLines(p: Player, ctx: RoomCtx, info: ReturnType<typeof read>, i: number): string[] {
  const { team } = ctx;
  const { tier, s, L, added } = info;
  const isNew = added.includes(p.name);
  const lines = [
    isNew
      ? `${team.manager} picked me up this week. Nobody has told me where the bathrooms are.`
      : `Warming up. ${rec(team)} does not warm up, but I do.`,
    tier === "collapse"
      ? `${L} straight losses and I am out here doing high knees like it matters. Who do I talk to about a trade?`
      : tier === "dynasty"
        ? `${s} straight. I want a raise. In fake points. Paid in fake money.`
        : `${rec(team)}. I can't tell if I'm on a good team or a hostage situation.`,
    team.moves >= 4
      ? `${team.moves} moves this week. If I see a suitcase with my name on it I'm walking into the sea.`
      : `I asked ${team.manager} for feedback. He sent me a thumbs up emoji. That's it.`,
    `Rank ${team.rank}. I can count, Coach. I just choose not to.`,
    i === 0
      ? `Hey, intern. Tell the booth ${p.name} is ready. Has always been ready. Write it down.`
      : `Don't look at me, I just run where the clipboard points.`,
  ];
  return lines;
}

function npcs(ctx: RoomCtx): NpcSpec[] {
  const { data, team } = ctx;
  const info = read(ctx);
  const { tier, s, L, n, rival, latest, leader, bottom, dropped } = info;
  const M = team.manager;
  const fanMood: Mood = tier === "collapse" ? (team.effects.fire ? "panic" : "angry") : tier === "dynasty" ? "happy" : "neutral";

  const deb: NpcSpec = {
    id: "deb",
    name: "Deb",
    look: cast("deb"),
    x: 295,
    scale: 0.92,
    behavior: "wander",
    range: 35,
    speed: 40,
    voice: "deb",
    mood: tier === "collapse" ? "smug" : "neutral",
    lines: [
      `Deb, live from the sideline. ${team.name}: ${rec(team)}, ${streakTag(s)}, rank ${team.rank} of ${n}.`,
      tier === "collapse"
        ? `I've covered ${L} straight losses here. I have stopped bringing a coat. I bring a fire extinguisher.`
        : tier === "dynasty"
          ? `${s} straight wins. I am contractually required to sound excited. This is me excited.`
          : `${rec(team)}. I've done more exciting live shots from a DMV.`,
      latest ? `From the wire: ${latest.headline}. ${latest.when}.` : `No roster moves from ${M} on the wire. Either a plan, or a nap.`,
      leader.rosterId === team.rosterId
        ? `For context, this is the best team in the league. Please lower your expectations for the league.`
        : `For context, ${leader.name} lead the league at ${rec(leader)}. This is not them.`,
      bottom.rosterId === team.rosterId
        ? `Dead last. Rank ${n} of ${n}. I'm told the scoreboard asked to be traded.`
        : `At least they're not ${bottom.name}. That's the whole story. That's the good news.`,
      team.effects.newsVan ? `We have the satellite truck here because ${M} made the most recent move in the league. Thrilling.` : `Back to you, Rick. Please don't yell.`,
    ],
  };

  const coach: NpcSpec = {
    id: "coach",
    name: "Coach (1v1)",
    look: cast("coach"),
    x: 582,
    scale: 1.04,
    facing: -1,
    voice: "coach",
    action: "showdown",
    mood: tier === "collapse" ? "angry" : tier === "dynasty" ? "smug" : "neutral",
    lines: [
      `Think you can do better than ${M}? Tap me. One on one. Please. Anybody.`,
      tier === "collapse" ? `${L} straight. I've started drawing the plays in crayon so ${M} can follow along.` : `Don't talk to me, I'm thinking.`,
      `${rec(team)}. I coach 'em, he picks 'em. Write that on my tombstone.`,
    ],
  };

  const gmMood: Mood = tier === "collapse" ? (team.effects.fire ? "panic" : "sad") : tier === "dynasty" ? "smug" : "neutral";
  const gm: NpcSpec = {
    id: "gm",
    name: M,
    role: "GM",
    look: gmLook(team),
    x: 485,
    scale: 0.92,
    behavior: "wander",
    range: 30,
    speed: 45,
    voice: "gm",
    mood: gmMood,
    lines: [
      tier === "collapse"
        ? `${L} in a row is a SAMPLE SIZE, Deb. Look it up.`
        : tier === "dynasty"
          ? `${s} straight. Say it with me: genius. Gen. Ius.`
          : `${rec(team)} is a foundation. You build on foundations. Stop writing that down.`,
      latest
        ? latest.added.length
          ? `${latest.added[0]} was the plan all along. The plan is fluid. The plan is a puddle.`
          : `Dropping ${latest.dropped[0] ?? "that guy"} was addition by subtraction. Look it up.`
        : `Zero moves. That's called patience, you vultures.`,
      `Approval ${team.approval}%? Who are they polling, the parking lot?`,
      rival ? `${rival.manager} is on MY sideline. Security? Security. Hello?` : `This is my field. My rules. My ${rec(team)}.`,
      dropped.length ? `${dropped[0]} will thank me one day. From another team. Probably mad.` : `I trust my roster. Mostly. Some of it.`,
    ],
  };

  const fan1: NpcSpec = {
    id: "fan1",
    name: tier === "collapse" ? "Furious Fan" : tier === "dynasty" ? "Hammered Fan" : "Confused Fan",
    look: cast("fan"),
    x: 198,
    scale: 1.04,
    voice: "fan",
    mood: fanMood,
    lines:
      tier === "collapse"
        ? [
            `${L} STRAIGHT, ${M.toUpperCase()}! I PAINTED MY WHOLE FUCKING FACE FOR THIS!`,
            `APPROVAL ${team.approval}%! MY FOAM FINGER HAS A HIGHER APPROVAL RATING!`,
            `RANK ${team.rank} OF ${n}! I'M GONNA START ROOTING FOR ${(info.leader.name).toUpperCase()} OUT OF SPITE!`,
            `I DIDN'T BRING THIS BEER TO DRINK. I BROUGHT IT TO THROW.`,
            `FIRE THE GM! FIRE THE COACH! FIRE THE GUY WHO SELLS PRETZELS! FIRE EVERYBODY!`,
          ]
        : tier === "dynasty"
          ? [
              `${s} IN A ROW! I'M GETTING ${M.toUpperCase()}'S AVATAR TATTOOED ON MY ASS!`,
              `RANK ${team.rank}! RANK ${team.rank}! I DON'T KNOW WHAT ELSE TO YELL! RANK ${team.rank}!`,
              `I'VE HAD ELEVEN BEERS AND ${rec(team)} IS STILL THE BEST THING THAT HAPPENED TODAY!`,
              `HEY ${rival ? rival.manager.toUpperCase() : "VISITORS"}! SCOREBOARD, BITCH!`,
              `SOMEBODY LIGHT ANOTHER FIREWORK! I DON'T CARE IF IT'S LEGAL!`,
            ]
          : [
              `${rec(team)}! WOOO! ...is that good? Somebody tell me if I should be yelling.`,
              `Rank ${team.rank} of ${n}. I paid full price for a mid-table experience.`,
              `I came for a riot or a parade. I got a team doing its taxes.`,
              s > 0 ? `${s} straight wins! Is this a streak? Can I start screaming yet?` : s < 0 ? `${L} straight losses. Not enough to riot. Just enough to sulk.` : `No streak. No soul. Pass me a beer.`,
              `Wake me up when ${M} does something.`,
            ],
  };

  const fan2: NpcSpec = {
    id: "fan2",
    name: tier === "collapse" ? "Ticket Holder" : tier === "dynasty" ? "Bandwagon Guy" : "Bored Fan",
    look: cast("fan"),
    x: 762,
    scale: 1.04,
    facing: -1,
    voice: "fan",
    mood: tier === "collapse" ? "sad" : tier === "dynasty" ? "happy" : "neutral",
    lines:
      tier === "collapse"
        ? [
            `I've had season tickets through ${L} straight losses. I'm not a fan anymore. I'm a hostage.`,
            team.effects.trucks ? `There's a moving truck on the field and honestly I want to get in it.` : `My kids asked why I'm crying. I said "${team.name}." They understood.`,
            `I'm selling my seats. Price: free. Bonus: I'll pay you.`,
            `${team.losses} losses. I'm out of beer AND out of hope. Mostly beer.`,
          ]
        : tier === "dynasty"
          ? [
              `Been a fan since... week ${data.week}? Ride or die, baby.`,
              `${s} straight! I just bought a jersey. Whose jersey? Doesn't matter. Ours.`,
              `Tell ${info.coldest.manager} to enjoy that ${streakTag(info.coldest.streak)}. Not my problem anymore.`,
              `I don't even know the rules. I know winning. Winning feels great.`,
            ]
          : [
              `${rec(team)}. My team is a participation trophy with a parking lot.`,
              `${info.hottest.name} are ${streakTag(info.hottest.streak)}. We're... we're here. We're definitely here.`,
              `I'd boo, but you need to feel something to boo.`,
              `The hot dog is the best player on this team. It's also mid.`,
            ],
  };

  const players: NpcSpec[] = info.starters.map((p, i) => ({
    id: `p-${p.id}`,
    name: p.name,
    role: p.pos,
    look: playerLook(p, team),
    x: [672, 935, 1035][i],
    scale: [0.9, 1.0, 0.9][i],
    behavior: "pace" as const,
    range: i === 0 ? 18 : 24,
    speed: 55 + i * 12,
    voice: "player" as const,
    mood: (tier === "collapse" ? "sad" : tier === "dynasty" ? "happy" : "neutral") as Mood,
    lines: playerLines(p, ctx, info, i),
  }));

  const visitors: NpcSpec[] = rival
    ? [
        {
          id: "rival",
          name: rival.manager,
          role: "Rival GM",
          look: gmLook(rival),
          x: 388,
          scale: 1.03,
          facing: 1,
          voice: "gm",
          mood: rival.rank < team.rank ? "smug" : "angry",
          lines:
            rival.rank < team.rank
              ? [
                  `Rank ${rival.rank} saying hi to rank ${team.rank}. You can see me from here, right? Up here?`,
                  `${rec(rival)} versus ${rec(team)}, ${M}. I'd explain the math but you'd start a waiver claim halfway through.`,
                  tier === "collapse" ? `${L} straight! I drove here just to watch. Best parking of my life, nobody's here.` : `Nice stadium. Shame about the team in it.`,
                  `Tell your coach I said hi. He seems sad. Wonder why.`,
                ]
              : [
                  `${rec(team)}? I'm ${rec(rival)}. One spot. ONE SPOT, ${M}. I'm coming for it.`,
                  tier === "dynasty" ? `${s} straight is luck. Lucky lucky luck. I'm writing it in my diary as luck.` : `Enjoy rank ${team.rank} while it lasts, you smug asshole.`,
                  `I'm only on your sideline because the visitor tunnel smells like your waiver strategy.`,
                  `Your bench looks expensive. Shame what you put on it.`,
                ],
        },
      ]
    : [];

  return [fan1, deb, ...visitors, gm, coach, ...players, fan2];
}

/* ------------------------------------------------------------------ */
/* The live report                                                     */
/* ------------------------------------------------------------------ */

function script(ctx: RoomCtx): { who: string; text: string }[] {
  const { team } = ctx;
  const info = read(ctx);
  const { tier, s, L, n, rival, latest, leader, bottom, added, dropped, starters } = info;
  const M = team.manager;
  const p0 = starters[0] ? `p-${starters[0].id}` : null;
  const p0name = starters[0]?.name ?? "the starters";
  const out: { who: string; text: string }[] = [];
  const say = (who: string | null, text: string) => {
    if (who) out.push({ who, text });
  };

  // Opening
  if (tier === "collapse") {
    say("deb", `Deb, live from home of ${team.name}. ${rec(team)}. ${L} straight losses. ${team.effects.fire ? "And the stadium is, technically, on fire." : "The crowd has thoughts."}`);
    say("fan1", `${L} STRAIGHT, ${M.toUpperCase()}! ${team.effects.fire ? "THE SEATS ARE ON FIRE AND THEY'RE STILL BETTER THAN YOUR LINEUP!" : "I WANT A REFUND! ON MY WHOLE LIFE!"}`);
    say("deb", `Sir, we're live.`);
    say("fan1", `GOOD. APPROVAL ${team.approval}%, ${M}! I HOPE YOUR PHONE IS ON!`);
  } else if (tier === "dynasty") {
    say("deb", `Deb, live from home of ${team.name}. ${rec(team)}, ${s} straight wins, rank ${team.rank}. ${team.effects.fireworks ? "Someone is launching fireworks and security is clapping." : "The city is, and I hate this word, buzzing."}`);
    say("fan1", `${s} IN A ROW! ${M.toUpperCase()} FOR PRESIDENT! OF EVERYTHING!`);
    say("deb", `Sir, please get your foam finger out of my shot.`);
    say("fan1", `NO! THE FINGER HAS EARNED THIS!`);
  } else {
    say("deb", `Deb, live from home of ${team.name}. ${rec(team)}, ${s === 0 ? "no streak" : `${streakTag(s)}`}, rank ${team.rank} of ${n}. A team. Playing football. Allegedly.`);
    say("fan1", `${rec(team)}! WOOOO! ...Deb, is that good? Should I be yelling?`);
    say("deb", `It's rank ${team.rank} of ${n}. Yell at about half volume.`);
    say("fan2", `I came for a riot or a parade. I got a team doing its taxes.`);
  }

  // The coach weighs in
  if (tier === "collapse") {
    say("coach", `Don't look at me, Deb. I coach 'em. ${M} picks 'em. I'd like that on the record and on my tombstone.`);
  } else if (tier === "dynasty") {
    say("coach", `Nobody say the streak number out loud. Nobody. I've seen what happens.`);
    say("deb", `It's ${s}, Coach.`);
    say("coach", `GODDAMMIT, DEB.`);
  } else {
    say("coach", `Middle of the table is where coaches go to die slowly. Like a houseplant. In a closet.`);
  }

  // The manager and the real recent moves
  say("deb", `${M}, a word?`);
  if (latest) {
    say("deb", `The wire says: ${latest.headline}. Explain yourself.`);
    if (latest.added.length) {
      say("gm", `${latest.added[0]} was the plan all along. The plan is fluid. The plan is, at times, a puddle.`);
    } else {
      say("gm", `Addition by subtraction, Deb. You wouldn't understand, you have a microphone.`);
    }
    if (dropped.length && p0) say(p0, `He dropped ${dropped[0]}. I'm stretching extra hard so I'm not next.`);
  } else {
    say("deb", `No roster moves from you on the wire. Not one.`);
    say("gm", `That's called patience. Look it up. Actually don't, I'll handle the looking up.`);
  }
  if (team.effects.suitcases) {
    say("deb", `${team.moves} roster moves in a week. There is a literal line of suitcases at the tunnel.`);
    say(p0, `Is my bag in that line? Coach, is MY bag in that line?`);
    say("coach", `Keep stretching, ${p0name}. Don't make eye contact with the luggage.`);
  } else if (added.length > 1) {
    say("deb", `Recent additions include ${added.slice(0, 2).join(" and ")}. Bold strategy: more players.`);
  }

  // State-specific escalation
  if (tier === "collapse") {
    say("gm", `${L} in a row is a sample size, Deb. That's science.`);
    say("fan2", `${team.losses} losses is also science. It's the science of me crying in my car.`);
    if (team.effects.trucks) {
      say("deb", `There is also a moving truck on the sideline. The driver says he's "just waiting."`);
      say("gm", `That truck is for... equipment. Equipment that's moving. Away. Temporarily.`);
    } else {
      say("fan1", `FIRE ${M.toUpperCase()}! I MADE A SIGN! I SPELLED IT RIGHT, UNLIKE YOUR DEPTH CHART!`);
    }
    if (team.effects.fire) say("coach", `Somebody grab the cooler, section 112 is fully engulfed. No, the GATORADE cooler, dumbass.`);
  } else if (tier === "dynasty") {
    say("gm", `Write this down, Deb: genius. G-E-N... look, just write genius.`);
    if (team.effects.statue) {
      say("deb", `Ownership has unveiled a solid gold statue of ${M}. It's the ugliest thing I've ever seen.`);
      say("gm", `It's ME, Deb.`);
      say("deb", `I'm aware.`);
    } else {
      say("deb", `The statue committee says ${8 - s} more straight wins and they start pouring gold.`);
      say("gm", `Tell them to warm up the gold.`);
    }
  } else {
    if (s < 0) {
      say("fan1", `${L} straight losses. Not enough to riot. Just enough to sulk aggressively.`);
    } else if (s > 0) {
      say("fan1", `${s} straight wins! Is this a streak? Do we get fireworks? Somebody tell me I can get fireworks!`);
      say("deb", `Three in a row gets bunting. Five gets fireworks. That's league policy.`);
    }
    say("gm", `${rec(team)} is a foundation, Deb. You build on foundations.`);
    say("fan2", `You've been building on it all season. It's a parking lot.`);
  }

  // The visiting rival
  if (rival) {
    if (rival.rank < team.rank) {
      say("rival", `Rank ${rival.rank} here, ${M}. Just visiting rank ${team.rank}. Like a zoo.`);
      say("gm", `Who let ${rival.manager} on my field?!`);
      say("rival", `It's ${rec(rival)} to ${rec(team)}. I let myself on, you dumbass.`);
    } else {
      say("rival", `Rank ${rival.rank}, ${M}. One spot back. ONE. I can smell your waiver wire from here.`);
      say("gm", `Enjoy the view from ${rec(rival)}, asshole.`);
    }
  }

  // Sign-off
  if (leader.rosterId !== team.rosterId && bottom.rosterId !== team.rosterId) {
    say("deb", `Meanwhile ${leader.name} sit at the top at ${rec(leader)}. Must be nice. Back to you, Rick.`);
  } else if (bottom.rosterId === team.rosterId) {
    say("deb", `For the record: dead last. ${n} of ${n}. Back to you, Rick, and please don't yell.`);
  } else {
    say("deb", `Number one in the league. Somebody check the math. Back to you, Rick.`);
  }
  say("coach", `Hey, intern. Yeah, you. Think you can call plays better than ${M}? Tap me. One on one.`);

  return out;
}

/* ------------------------------------------------------------------ */
/* Overlays                                                            */
/* ------------------------------------------------------------------ */

// Lower-bowl seating sections, in room units, used for tarps and fires.
const SECTIONS = [
  { x: 250, y: 238, w: 92, h: 70 },
  { x: 960, y: 230, w: 100, h: 76 },
  { x: 560, y: 248, w: 96, h: 62 },
  { x: 1110, y: 228, w: 70, h: 74 },
  { x: 400, y: 200, w: 86, h: 40 },
  { x: 720, y: 246, w: 84, h: 62 },
  { x: 1150, y: 130, w: 70, h: 40 },
  { x: 60, y: 120, w: 90, h: 50 },
];

function Tarp({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="#1e3a8a" stroke={INK} strokeWidth={2.5} rx={3} />
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1={x + w * f} y1={y + 3} x2={x + w * f + 4} y2={y + h - 3} stroke="#172554" strokeWidth={2} />
      ))}
      <text x={x + w / 2} y={y + h / 2 + 5} textAnchor="middle" fontSize={13} fill="#93c5fd" style={SIGN}>
        SEATS AVAILABLE
      </text>
    </g>
  );
}

function Flame({ x, y, s = 1, delay = 0 }: { x: number; y: number; s?: number; delay?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {[0, 1, 2].map((i) => (
        <circle key={i} className="smoke" cx={-6 + i * 6} cy={-48} r={12} fill="#334155" style={{ animationDelay: `${delay + i * 1.1}s` }} />
      ))}
      <path className="flame" d="M0 0 C-22 0 -26 -22 -12 -40 C-10 -28 -4 -26 -4 -34 C-4 -46 4 -56 6 -64 C10 -46 24 -36 22 -18 C21 -6 12 0 0 0 Z" fill="#f97316" stroke={INK} strokeWidth={2.5} style={{ animationDelay: `${delay}s` }} />
      <path className="flame" d="M0 -2 C-10 -2 -12 -14 -5 -24 C-3 -18 2 -18 2 -26 C8 -18 12 -12 10 -6 C9 -3 5 -2 0 -2 Z" fill="#fde047" style={{ animationDelay: `${delay + 0.2}s` }} />
    </g>
  );
}

function Banner({ x, y, w, text, fill, color = "#fff", rot = 0, delay = 0 }: { x: number; y: number; w: number; text: string; fill: string; color?: string; rot?: number; delay?: number }) {
  const size = Math.min(22, (w * 2.1) / Math.max(4, text.length));
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <g className="stadium-sway" style={{ animationDelay: `${delay}s` }}>
        <line x1={-w / 2 - 6} y1={-6} x2={-w / 2 + 2} y2={4} stroke={INK} strokeWidth={2} />
        <line x1={w / 2 + 6} y1={-6} x2={w / 2 - 2} y2={4} stroke={INK} strokeWidth={2} />
        <path d={`M${-w / 2} 0 H${w / 2} V30 L${w / 2 - 6} 34 L${w / 2 - 14} 30 H${-w / 2 + 10} L${-w / 2 + 4} 35 L${-w / 2} 30 Z`} fill={fill} stroke={INK} strokeWidth={2.5} />
        <text x={0} y={16 + size * 0.36} textAnchor="middle" fontSize={size} fill={color} style={SIGN} letterSpacing={0.5}>
          {text}
        </text>
      </g>
    </g>
  );
}

function Scoreboard({ team, n, tier }: { team: Team; n: number; tier: Tier }) {
  const color = tier === "collapse" ? "#f87171" : tier === "dynasty" ? "#fde047" : "#e2e8f0";
  const name = team.name.toUpperCase();
  const nameSize = Math.max(11, Math.min(26, 225 / (name.length * 0.44)));
  const s = team.streak;
  return (
    <g>
      <rect x={514} y={62} width={235} height={80} fill="#020617" opacity={0.85} />
      <g className={tier === "collapse" ? "stadium-flicker" : undefined}>
        <text x={631} y={84} textAnchor="middle" fontSize={nameSize} fill={color} style={SIGN} letterSpacing={0.8}>
          {name}
        </text>
        <text x={540} y={120} fontSize={36} fill="#fff" style={SIGN}>
          {rec(team)}
        </text>
        <rect x={640} y={93} width={50} height={30} rx={4} fill={s > 0 ? "#15803d" : s < 0 ? "#b91c1c" : "#475569"} stroke="#000" strokeWidth={1.5} />
        <text x={665} y={117} textAnchor="middle" fontSize={26} fill="#fff" style={SIGN}>
          {streakTag(s)}
        </text>
        <text x={705} y={104} fontSize={11} fill="#94a3b8" style={SIGN}>RANK</text>
        <text x={705} y={122} fontSize={20} fill={color} style={SIGN}>
          #{team.rank}/{n}
        </text>
        <text x={631} y={138} textAnchor="middle" fontSize={11} fill="#94a3b8" style={SIGN} letterSpacing={1}>
          {`${team.points.toFixed(1)} PTS · APPROVAL ${team.approval}% · ${team.status.toUpperCase()}`}
        </text>
      </g>
      <circle className="blink" cx={522} cy={70} r={3} fill="#ef4444" />
    </g>
  );
}

function Background(ctx: RoomCtx) {
  const { team } = ctx;
  const info = read(ctx);
  const { tier, n, L, s, dropped } = info;
  const fx = team.effects;
  const hue = teamHue(team);
  const tarps = tier === "collapse" ? (fx.fire ? 8 : fx.trucks ? 6 : 4) : tier === "mid" ? (s < 0 ? 2 : 1) : 0;

  return (
    <>
      <image href="/art/stadium.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />

      {/* Lighting mood */}
      {tier === "collapse" && <rect x={0} y={0} width={1260} height={540} fill="#7f1d1d" opacity={fx.fire ? 0.22 : 0.12} />}
      {tier === "dynasty" && <rect x={0} y={0} width={1260} height={400} fill="#facc15" opacity={0.08} />}
      {/* Dead floodlights: one when mediocre, two plus a flickering one when collapsing */}
      {tier !== "dynasty" && <rect x={288} y={29} width={88} height={62} rx={6} fill="#0b1226" opacity={0.85} />}
      {tier === "collapse" && (
        <>
          <rect x={886} y={29} width={88} height={62} rx={6} fill="#0b1226" opacity={0.9} />
          <rect className="stadium-flicker" x={1074} y={2} width={98} height={64} rx={6} fill="#0b1226" />
        </>
      )}

      {/* Empty seats */}
      {SECTIONS.slice(0, tarps).map((sec, i) => (
        <Tarp key={i} {...sec} />
      ))}

      {/* Fire in the stands */}
      {fx.fire &&
        [
          [300, 300, 1.3],
          [610, 305, 1.1],
          [1010, 300, 1.4],
          [450, 238, 0.9],
          [1140, 296, 1],
          [770, 300, 0.9],
          [140, 170, 0.8],
        ].map(([x, y, sc], i) => <Flame key={i} x={x} y={y} s={sc} delay={i * 0.17} />)}
      {fx.trucks && !fx.fire && [[1010, 300, 0.9], [300, 300, 0.7]].map(([x, y, sc], i) => <Flame key={i} x={x} y={y} s={sc} delay={i * 0.3} />)}
      {fx.protest && (
        <g>
          {/* Trash can fire */}
          <Flame x={789} y={360} s={0.55} />
        </g>
      )}

      {/* Signs in the crowd */}
      {tier === "collapse" && (
        <>
          <Banner x={330} y={262} w={150} text={`FIRE ${team.manager}`.toUpperCase()} fill="#dc2626" rot={-3} />
          <Banner x={680} y={272} w={130} text={`${L} STRAIGHT L'S`} fill="#f8fafc" color="#b91c1c" rot={2} delay={0.4} />
          <Banner x={890} y={190} w={130} text={`APPROVAL ${team.approval}%`} fill="#facc15" color={INK} rot={-2} delay={0.8} />
          <Banner x={1020} y={140} w={100} text={`#${team.rank} OF ${n}`} fill="#0f172a" rot={3} delay={1.1} />
          <Banner x={470} y={150} w={110} text={`${team.losses} LOSSES`} fill="#f97316" color={INK} rot={2} delay={0.6} />
        </>
      )}
      {tier === "mid" && (
        <>
          <Banner x={330} y={262} w={140} text={`${rec(team)} · IT'S FINE`} fill="#64748b" rot={-2} />
          <Banner x={890} y={190} w={130} text={`WE'RE #${team.rank}! (OF ${n})`} fill="#e2e8f0" color={INK} rot={2} delay={0.5} />
          <Banner x={680} y={272} w={110} text={s > 0 ? `${streakTag(s)}. HOPE?` : s < 0 ? `${streakTag(s)}. MEH.` : "ZERO STREAK"} fill="#94a3b8" color={INK} rot={-1} delay={0.9} />
        </>
      )}
      {tier === "dynasty" && (
        <>
          <Banner x={330} y={262} w={150} text={`${s} STRAIGHT!`} fill={`hsl(${hue} 75% 42%)`} rot={-3} />
          <Banner x={680} y={272} w={150} text={`${team.manager} FOREVER`.toUpperCase()} fill="#facc15" color={INK} rot={2} delay={0.4} />
          <Banner x={890} y={190} w={130} text={`#${team.rank} OF ${n}`} fill="#f8fafc" color={INK} rot={-2} delay={0.8} />
          <Banner x={470} y={150} w={120} text={`${rec(team)} BABY`} fill={`hsl(${hue} 75% 42%)`} rot={2} delay={0.2} />
        </>
      )}

      {/* Fireworks */}
      {(fx.fireworks || fx.bunting) &&
        [
          [230, 40, "#f472b6"],
          [440, 30, "#fde047"],
          [820, 40, "#34d399"],
          [1020, 25, "#60a5fa"],
          [1215, 50, "#f97316"],
          [620, 22, "#fde047"],
        ]
          .slice(0, fx.fireworks ? 6 : 2)
          .map(([x, y, c], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              <g className="burst" style={{ animationDelay: `${i * 0.37}s` }}>
                {Array.from({ length: 12 }, (_, k) => {
                  const a = (k / 12) * Math.PI * 2;
                  return <line key={k} x1={Math.cos(a) * 8} y1={Math.sin(a) * 8} x2={Math.cos(a) * 30} y2={Math.sin(a) * 30} stroke={c as string} strokeWidth={3.5} strokeLinecap="round" />;
                })}
                <circle r={5} fill="#fff" />
              </g>
            </g>
          ))}

      {/* Bunting along the wall */}
      {fx.bunting && (
        <g>
          <path d="M232 330 Q 470 345 700 330 Q 940 345 1180 330" fill="none" stroke={INK} strokeWidth={2} />
          {Array.from({ length: 24 }, (_, i) => {
            const x = 240 + i * 39;
            const y = 331 + Math.sin(((x - 232) / 468) * Math.PI) * 8;
            return <path key={i} d={`M${x} ${y} l22 0 l-11 22 z`} fill={i % 2 ? "#facc15" : `hsl(${hue} 75% 45%)`} stroke={INK} strokeWidth={1.8} />;
          })}
        </g>
      )}

      {/* Statue: gold manager when the streak hits 8, scaffolding before that */}
      {fx.statue ? (
        <g>
          {/* Stands on the tunnel roof, clear of the HUD and the door label */}
          <rect x={136} y={150} width={78} height={42} fill="#ca8a04" stroke={INK} strokeWidth={3} />
          <rect x={128} y={144} width={94} height={10} fill="#eab308" stroke={INK} strokeWidth={3} />
          <text x={175} y={168} textAnchor="middle" fontSize={12} fill={INK} style={SIGN}>{team.manager.toUpperCase()}</text>
          <text x={175} y={184} textAnchor="middle" fontSize={11} fill={INK} style={SIGN}>{`${s} STRAIGHT · ${rec(team)}`}</text>
          <g className="stadium-statue" transform="translate(175 146) scale(0.45)" style={{ filter: "sepia(1) saturate(5) hue-rotate(-12deg) brightness(1.05) contrast(1.1)" }}>
            <Character look={gmLook(team)} />
          </g>
          <circle className="blink" cx={146} cy={70} r={3} fill="#fff" />
          <circle className="blink" cx={206} cy={100} r={2.5} fill="#fff" style={{ animationDelay: "0.6s" }} />
        </g>
      ) : (
        fx.bunting && (
          <g>
            <rect x={136} y={60} width={78} height={132} fill="none" stroke="#94a3b8" strokeWidth={3} />
            <path d="M136 60 L214 192 M214 60 L136 192 M136 150 H214" stroke="#94a3b8" strokeWidth={2} />
            <path d="M152 150 C152 112 162 92 175 90 C188 92 198 112 198 150 Z" fill="#cbd5e1" stroke={INK} strokeWidth={2} />
            <rect x={118} y={150} width={114} height={38} fill="#f8fafc" stroke={INK} strokeWidth={2} />
            <text x={175} y={166} textAnchor="middle" fontSize={12} fill={INK} style={SIGN}>{`STATUE OF ${team.manager}`.toUpperCase()}</text>
            <text x={175} y={182} textAnchor="middle" fontSize={12} fill="#b91c1c" style={SIGN}>{`PENDING · ${8 - s} MORE WINS`}</text>
          </g>
        )
      )}

      {/* Relocation truck */}
      {fx.trucks && (
        <g transform="translate(880 300)">
          <rect x={0} y={0} width={170} height={84} rx={4} fill="#f8fafc" stroke={INK} strokeWidth={3} />
          <rect x={0} y={0} width={170} height={16} fill="#ea580c" stroke={INK} strokeWidth={3} />
          <text x={85} y={42} textAnchor="middle" fontSize={22} fill="#ea580c" style={SIGN}>RELOCATION EXPRESS</text>
          <text x={85} y={62} textAnchor="middle" fontSize={14} fill={INK} style={SIGN}>{`ONE WAY · LOADED AFTER L${L}`}</text>
          <text x={85} y={78} textAnchor="middle" fontSize={11} fill="#64748b" style={SIGN}>NO REFUNDS · NO QUESTIONS</text>
          <path d="M170 24 H212 L236 52 V84 H170 Z" fill="#ea580c" stroke={INK} strokeWidth={3} />
          <path d="M178 30 H208 L226 52 H178 Z" fill="#bae6fd" stroke={INK} strokeWidth={2.5} />
          {[34, 132, 206].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy={88} r={14} fill="#1e293b" stroke={INK} strokeWidth={3} />
              <circle cx={cx} cy={88} r={5} fill="#94a3b8" />
            </g>
          ))}
        </g>
      )}

      {/* News van: this team made the league's most recent move */}
      {fx.newsVan && (
        <g transform="translate(236 330)">
          <line x1={50} y1={2} x2={62} y2={-26} stroke={INK} strokeWidth={3} />
          <ellipse cx={64} cy={-30} rx={18} ry={9} fill="#e2e8f0" stroke={INK} strokeWidth={2.5} transform="rotate(-25 64 -30)" />
          <rect x={0} y={0} width={112} height={56} rx={8} fill="#f8fafc" stroke={INK} strokeWidth={3} />
          <rect x={0} y={20} width={112} height={14} fill="#dc2626" />
          <text x={56} y={31} textAnchor="middle" fontSize={13} fill="#fff" style={SIGN}>CH. 8 · LIVE</text>
          <text x={56} y={50} textAnchor="middle" fontSize={10} fill={INK} style={SIGN}>LATEST MOVE IN THE LEAGUE</text>
          <circle className="blink" cx={14} cy={10} r={4} fill="#ef4444" />
          <circle cx={22} cy={60} r={9} fill="#1e293b" stroke={INK} strokeWidth={2.5} />
          <circle cx={90} cy={60} r={9} fill="#1e293b" stroke={INK} strokeWidth={2.5} />
        </g>
      )}

      {/* Locker room door in the wall */}
      <g>
        <rect x={826} y={296} width={46} height={100} fill="#1e293b" stroke={INK} strokeWidth={3} />
        <rect x={832} y={304} width={34} height={92} fill="#0b1226" />
        <circle cx={860} cy={352} r={2.5} fill="#cbd5e1" />
        <rect x={816} y={281} width={66} height={16} rx={2} fill="#facc15" stroke={INK} strokeWidth={2} />
        <text x={849} y={294} textAnchor="middle" fontSize={13} fill={INK} style={SIGN}>LOCKERS</text>
      </g>
      {/* Practice field gate by the end zone */}
      <g>
        <rect x={1112} y={318} width={62} height={78} fill="#14532d" stroke={INK} strokeWidth={3} />
        {[1122, 1134, 1146, 1158].map((x) => (
          <line key={x} x1={x} y1={322} x2={x} y2={396} stroke="#4ade80" strokeWidth={1.5} opacity={0.6} />
        ))}
        <rect x={1104} y={302} width={78} height={16} rx={2} fill="#f8fafc" stroke={INK} strokeWidth={2} />
        <text x={1143} y={315} textAnchor="middle" fontSize={12} fill={INK} style={SIGN}>PRACTICE FIELD →</text>
      </g>

      {/* Suitcase line at the tunnel: roster churn */}
      {fx.suitcases && (
        <g>
          <rect x={22} y={286} width={176} height={18} rx={3} fill="#f8fafc" stroke={INK} strokeWidth={2} />
          <text x={110} y={300} textAnchor="middle" fontSize={13} fill="#b91c1c" style={SIGN}>{`CHECKOUT LINE · ${team.moves} MOVES THIS WEEK`}</text>
          {Array.from({ length: Math.min(team.moves, 7) }, (_, i) => {
            const x = 30 + i * 24;
            const h = 22 + ((i * 7) % 3) * 4;
            const colors = ["#7c2d12", "#1d4ed8", "#9f1239", "#4d7c0f", "#6b21a8"];
            const tag = dropped[i];
            return (
              <g key={i}>
                <rect x={x} y={392 - h} width={22} height={h} rx={3} fill={colors[i % colors.length]} stroke={INK} strokeWidth={2} />
                <path d={`M${x + 7} ${392 - h} v-5 h8 v5`} fill="none" stroke={INK} strokeWidth={2} />
                {tag && (
                  <g transform={`translate(${x + 11} ${392 - h - 12}) rotate(-60)`}>
                    <text fontSize={9} fill="#f8fafc" stroke={INK} strokeWidth={2.2} paintOrder="stroke" style={SIGN}>{tag}</text>
                  </g>
                )}
              </g>
            );
          })}
        </g>
      )}

      <Scoreboard team={team} n={n} tier={tier} />
    </>
  );
}

function Foreground(ctx: RoomCtx) {
  const fx = ctx.team.effects;
  const hue = teamHue(ctx.team);
  if (fx.bunting) {
    const count = fx.statue ? 46 : fx.fireworks ? 34 : 20;
    const colors = ["#facc15", "#f472b6", "#60a5fa", "#34d399", `hsl(${hue} 80% 55%)`];
    return (
      <g pointerEvents="none">
        {Array.from({ length: count }, (_, i) => (
          <g key={i} transform={`translate(${(i * 197 + 37) % 1260} ${-10 - ((i * 53) % 60)})`}>
            <rect className="stadium-confetti" width={7} height={11} fill={colors[i % colors.length]} style={{ animationDelay: `${-((i * 0.61) % 4.6)}s`, animationDuration: `${3.8 + ((i * 0.37) % 1.8)}s` }} />
          </g>
        ))}
      </g>
    );
  }
  return null;
}

/* ------------------------------------------------------------------ */

const room: RoomDef = {
  id: "stadium",
  name: "The Stadium",
  width: 1260,
  floorY: 470,
  spawnX: 400,
  charScale: 0.82,
  doors: [
    { x: 110, to: "hub", label: "Main Street" },
    { x: 849, to: "locker", label: "Locker Room" },
    { x: 1143, to: "practice", label: "Practice Field" },
  ],
  blurb: (ctx) => {
    const { team } = ctx;
    const { tier, s, L } = read(ctx);
    if (team.effects.fire) return `${team.name} have lost ${L} straight. The stands are on fire. Deb is reporting live from the smoke.`;
    if (team.effects.trucks) return `${team.name} are ${rec(team)} after ${L} straight losses. A relocation truck is idling on the sideline.`;
    if (tier === "collapse") return `${team.name} have lost ${L} straight. Fans are protesting with very specific signs.`;
    if (team.effects.statue) return `${team.name} have won ${s} straight. There is a gold statue of ${team.manager}. It's hideous.`;
    if (tier === "dynasty") return `${team.name} have won ${s} straight. Bunting, confetti, and a coach begging everyone not to jinx it.`;
    if (team.effects.suitcases) return `${team.name} are ${rec(team)} with ${team.moves} moves this week. Suitcases are lining up at the tunnel.`;
    return `${team.name} are ${rec(team)}, rank ${team.rank}. The crowd is aggressively unbothered.`;
  },
  npcs,
  script,
  Background,
  Foreground,
};

export default room;
