import { cast, gmLook, playerLook } from "../Character";
import type { Mood, NpcSpec, Player, RoomCtx, RoomDef, Story, Team } from "../types";

/* ------------------------------------------------------------------ */
/* Data helpers: every fact below comes from ctx (Sleeper), nothing made up. */
/* ------------------------------------------------------------------ */

const BEBAS = { fontFamily: "var(--font-bebas), Impact, sans-serif" };
const INK = "#0f172a";

const rec = (t: Team) => `${t.wins}-${t.losses}`;
const streakTag = (t: Team) => (t.streak > 0 ? `W${t.streak}` : t.streak < 0 ? `L${-t.streak}` : "—");
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function wrap(text: string, max: number, lines: number) {
  const out: string[] = [];
  let cur = "";
  for (const w of text.split(/\s+/)) {
    if ((cur + " " + w).trim().length > max) {
      out.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) out.push(cur);
  if (out.length > lines) {
    const kept = out.slice(0, lines);
    kept[lines - 1] = cut(kept[lines - 1] + " " + out[lines], max);
    return kept;
  }
  return out;
}

type SignedCut = { story: Story; player: string; manager: string };
type Castoff = { player: Player; dropper: Team; owner: Team; story: Story };

function analyse({ data, team }: RoomCtx) {
  const teams = data.teams;
  const byRank = [...teams].sort((a, b) => a.rank - b.rank);
  const byId = new Map(teams.map((t) => [t.rosterId, t]));
  const mgr = (s: Story) => byId.get(s.rosterId)?.manager ?? s.team;

  const leader = byRank[0];
  const bottom = byRank[byRank.length - 1];
  const rival =
    byRank.find((t) => t.rank === team.rank - 1) ?? byRank.find((t) => t.rank === team.rank + 1) ?? byRank.find((t) => t !== team)!;
  const third = [leader, bottom, ...byRank].find((t) => t.rosterId !== team.rosterId && t.rosterId !== rival.rosterId) ?? rival;

  const losers = teams.filter((t) => t.streak < 0).sort((a, b) => a.streak - b.streak || a.rosterId - b.rosterId);
  const winners = teams.filter((t) => t.streak > 0).sort((a, b) => b.streak - a.streak || a.rosterId - b.rosterId);
  const sad = losers[0] as Team | undefined;
  const sad2 = losers[1] && losers[1].streak <= -2 ? losers[1] : undefined;
  const smug = winners[0] as Team | undefined;
  const busiest = [...teams].sort((a, b) => b.moves - a.moves || a.rosterId - b.rosterId)[0];
  const hated = [...teams].sort((a, b) => a.approval - b.approval || a.rosterId - b.rosterId)[0];
  const byPoints = [...teams].sort((a, b) => b.points - a.points);
  const ptsRank = (t: Team) => byPoints.indexOf(t) + 1;
  const avgPts = teams.reduce((s, t) => s + t.points, 0) / Math.max(1, teams.length);

  const stories = data.stories;
  const mine = stories.filter((s) => s.rosterId === team.rosterId);

  // A player a team signed and then cut: his drop appears in a newer story than his add, same team.
  let signedCut: SignedCut | undefined;
  for (let i = 0; i < stories.length && !signedCut; i++) {
    const s = stories[i];
    for (const p of s.dropped) {
      if (stories.slice(i + 1).some((o) => o.rosterId === s.rosterId && o.added.includes(p))) {
        signedCut = { story: s, player: p, manager: mgr(s) };
        break;
      }
    }
  }
  const lonelyDrop = stories.find((s) => s.dropped.length && !s.added.length);
  const worst = signedCut?.story ?? lonelyDrop ?? stories.find((s) => s.rosterId === bottom.rosterId) ?? stories[0];

  // A recently cut player who is still findable on a roster somewhere.
  let castoff: Castoff | undefined;
  for (const s of stories) {
    const dropper = byId.get(s.rosterId);
    if (!dropper) continue;
    for (const name of s.dropped) {
      const owner = teams.find((t) => t.players.some((p) => p.name === name && p.pos !== "DEF"));
      if (owner) {
        castoff = { player: owner.players.find((p) => p.name === name)!, dropper, owner, story: s };
        break;
      }
    }
    if (castoff) break;
  }

  const tab = [...teams].sort((a, b) => b.losses - a.losses || a.streak - b.streak || a.rosterId - b.rosterId).slice(0, 5);

  return { teams, byRank, byId, mgr, leader, bottom, rival, third, sad, sad2, smug, busiest, hated, ptsRank, avgPts, stories, mine, signedCut, worst, castoff, tab };
}

function move(s: Story, who: string) {
  if (s.kind === "trade") return `${who} made a trade. Nobody knows why, including ${who}`;
  if (s.added.length && s.dropped.length) return `${who} grabbed ${s.added[0]} and cut ${s.dropped[0]}`;
  if (s.added.length) return `${who} picked up ${s.added[0]} and cut nobody`;
  if (s.dropped.length) return `${who} dropped ${s.dropped[0]} for absolutely nobody`;
  return `${who} filed paperwork. Riveting`;
}

const FAN_NAMES = ["Sully", "Dougie", "Meatball", "Fitzy", "Tank", "Gator", "Boomer", "Nicky Two-Beers", "Big Ange", "Ritchie", "Paulie", "Dutch"];
const fanName = (t: Team, salt: number) => FAN_NAMES[(t.rosterId * 5 + salt) % FAN_NAMES.length];

/* ------------------------------------------------------------------ */
/* Room */
/* ------------------------------------------------------------------ */

function npcs(ctx: RoomCtx): NpcSpec[] {
  const { team } = ctx;
  const a = analyse(ctx);
  const { rival, third, sad, sad2, smug, busiest, worst, signedCut, castoff, hated } = a;

  const usedNames = new Set<string>();
  const uniqueFan = (t: Team, salt: number) => {
    let n = fanName(t, salt);
    for (let i = 1; usedNames.has(n); i++) n = fanName(t, salt + i);
    usedNames.add(n);
    return n;
  };
  const fanA = uniqueFan(team, 0);
  const fanB = uniqueFan(rival, 3);
  const fanC = uniqueFan(third, 7);

  const s0 = a.stories[0];
  const s1 = a.stories[1];
  const mineN = a.mine.length;

  const fanAMood: Mood = team.streak >= 3 ? "happy" : team.streak <= -3 ? "panic" : team.streak < 0 ? "sad" : team.rank <= 3 ? "smug" : "angry";

  const list: NpcSpec[] = [];

  if (sad) {
    list.push({
      id: "sad",
      name: sad.manager,
      role: `${streakTag(sad)} · drowning`,
      look: gmLook(sad),
      x: 190,
      mood: "sad",
      behavior: "idle",
      facing: 1,
      voice: "gm",
      lines: [
        `${-sad.streak} straight losses. I came here so nobody would say "${rec(sad)}" to me.`,
        `Moose, pour me whatever pairs well with ${plural(sad.losses, "loss")}.`,
        `The fans are protesting my stadium. I'm hiding in a bar. This is leadership.`,
        `Rank ${sad.rank}. Out of ${a.teams.length}. Don't do the math out loud.`,
        sad.moves ? `I made ${plural(sad.moves, "move")} this week. Every one of them made it worse.` : `I haven't made a move all week. Paralysis is a strategy.`,
        `If ${smug?.manager ?? "anybody"} buys me a drink out of pity, I'm drinking it out of spite.`,
      ],
    });
  }

  list.push({
    id: "fanA",
    name: fanA,
    role: `${team.name} die-hard`,
    look: cast("fan"),
    x: 300,
    scale: 1.03,
    mood: fanAMood,
    behavior: "wander",
    range: 50,
    voice: "fan",
    lines:
      team.streak >= 3
        ? [
            `${streakTag(team)}! ${team.streak} STRAIGHT! ${team.name.toUpperCase()}!`,
            `${rec(team)} and rank ${team.rank}. Somebody get me a bigger foam finger.`,
            `I'm not drunk, I'm ${team.streak}-games-in-a-row drunk. Different thing.`,
            `${team.manager} is a genius. I will hear nothing else. Approval ${team.approval}%, baby.`,
            `${rival.name} fans, line up. I've got ${team.streak} wins and one beer to throw.`,
          ]
        : team.streak <= -3
          ? [
              `${-team.streak} straight losses. I've started rooting for the bye week.`,
              `${rec(team)}. I painted my face for THIS? It's coming off with turpentine.`,
              `Rank ${team.rank}. I'm writing ${team.manager} a letter. It's just the record, over and over.`,
              `Approval rating ${team.approval}%. Honestly that seems generous.`,
              `Moose, hit me with the ${rec(team)}. Whatever that is. Make it hurt.`,
            ]
          : [
              `${rec(team)}, rank ${team.rank}. We're not good, we're not bad, we're a fucking shrug.`,
              `${team.name}! ${team.name}! ...anyone? No? Fine.`,
              `${team.manager} has ${team.approval}% approval. That's a C-minus. That's my whole life.`,
              mineN ? `We made ${plural(mineN, "move")} lately. I trust none of them.` : `No moves. Not one. ${team.manager} is asleep at the wheel.`,
              `${rival.name} is ${rec(rival)}. Don't even look at me, ${fanB}.`,
            ],
  });

  list.push({
    id: "fanB",
    name: fanB,
    role: `${rival.name} die-hard`,
    look: cast("fan"),
    x: 410,
    scale: 0.94,
    facing: -1,
    mood: rival.streak > 0 ? "smug" : "angry",
    behavior: "wander",
    range: 45,
    voice: "fan",
    lines: [
      `${rival.name}, ${rec(rival)}, rank ${rival.rank}. Write it down, ${fanA}.`,
      `${team.name} is ${rec(team)}. I'd say "nice try" but nobody tried.`,
      rival.streak > 0 ? `${streakTag(rival)}. We're cooking. Smell that? That's competence.` : `${streakTag(rival)}. Yeah, we're slumping. At least we slump with dignity.`,
      `${rival.manager} for commissioner. ${rival.manager} for president. ${rival.manager} for bartender.`,
      `Points? ${Math.round(rival.points)}. Yours? ${Math.round(team.points)}. I'm a math guy now.`,
    ],
  });

  list.push({
    id: "moose",
    name: "Moose",
    role: "Bartender",
    look: cast("bartender"),
    x: 535,
    scale: 1.05,
    mood: "neutral",
    behavior: "pace",
    range: 40,
    speed: 25,
    voice: "bartender",
    lines: [
      s0 ? `Latest move: ${move(s0, a.mgr(s0))}. I've seen better decisions at closing time.` : `Waiver wire's dead quiet. Nobody's even pretending to try.`,
      s1 ? `Before that: ${move(s1, a.mgr(s1))}. I don't serve that kind of desperation. I just watch it.` : `Slow week. I'd kill for a dumb trade.`,
      `${busiest.manager} made ${plural(busiest.moves, "move")} in a week. I've had fewer customers.`,
      signedCut ? `${signedCut.manager} signed ${signedCut.player} and cut him. I've had longer relationships with a bar napkin.` : `Nobody's signed-and-cut anybody this week. I'm almost disappointed.`,
      `Tab's on the wall. ${a.tab[0].manager}, you owe ${plural(a.tab[0].losses, "round")}. One per loss. House rules.`,
      `${hated.manager}'s face is on my dartboard. ${hated.approval}% approval. Earned it.`,
      `You want a drink or you want to talk about your roster? Because I only do one of those.`,
    ],
  });

  list.push({
    id: "kevin",
    name: "Kevin (off duty)",
    role: "Analytics, hammered",
    look: cast("kevin"),
    x: 650,
    mood: "happy",
    behavior: "wander",
    range: 55,
    speed: 40,
    voice: "kevin",
    lines: [
      `League average is ${Math.round(a.avgPts)} points. I've had ${team.rank + 2} beers. Both numbers are concerning.`,
      `${team.name}: ${a.ptsRank(team)}${ordinal(a.ptsRank(team))} in points, ${team.rank}${ordinal(team.rank)} in standings. ${a.ptsRank(team) < team.rank ? "Robbed. Statistically robbed. Hic." : a.ptsRank(team) > team.rank ? "That's luck. Pure, dumb, luck. I hate it." : "Perfectly calibrated. Disgusting."}`,
      `${a.leader.manager} has ${Math.round(a.leader.points)} points. I'd buy him a drink but correlation isn't causation.`,
      `${a.bottom.manager}: ${rec(a.bottom)}. The model gave him a 0% chance. The model was being nice.`,
      `I ran ten thousand simulations. In all of them, Moose cuts somebody off.`,
      `Approval ratings range from ${a.hated.approval}% to ${[...a.teams].sort((x, y) => y.approval - x.approval)[0].approval}%. That's a bigger spread than these wings.`,
    ],
  });

  list.push({
    id: "fanC",
    name: fanC,
    role: `${third.name} die-hard`,
    look: cast("fan"),
    x: 760,
    scale: 0.9,
    facing: -1,
    mood: third.rank === 1 ? "smug" : third.streak < 0 ? "angry" : "neutral",
    behavior: "wander",
    range: 50,
    voice: "fan",
    lines: [
      `${third.name}! ${rec(third)}! Rank ${third.rank}! I don't care that nobody asked!`,
      third.rank === 1 ? `First place. FIRST. You two are fighting over the kids' table.` : `We're ${rec(third)} and I'm still the happiest guy in here. Says a lot about you people.`,
      `${fanA}, your team is ${rec(team)}. My condolences. That's not a joke, I'm sending flowers.`,
      `${fanB} thinks ${rival.manager} is a genius. ${rival.manager} is ${rec(rival)}. Geniuses don't go ${rec(rival)}.`,
      worst ? `Did you see ${a.mgr(worst)}'s move? "${cut(worst.headline, 80)}." Hall of shame.` : `No moves this week. Everybody's scared. Good.`,
    ],
  });

  if (smug) {
    list.push({
      id: "smug",
      name: smug.manager,
      role: `${streakTag(smug)} · buying rounds`,
      look: gmLook(smug),
      x: 870,
      mood: "smug",
      behavior: "wander",
      range: 50,
      voice: "gm",
      lines: [
        `${smug.streak} straight wins. Next round's on me. Not you, ${sad?.manager ?? "loser"}.`,
        `${rec(smug)}, rank ${smug.rank}. I'd say it's skill, but it's mostly skill.`,
        `Approval ${smug.approval}%. They love me. Moose, tell them they love me.`,
        `I don't check the waiver wire. The waiver wire checks me.`,
        sad ? `${sad.manager}, buddy, cheer up. You're only ${rec(sad)}. Oh wait. That's bad.` : `Nobody's even losing hard enough to roast. Disappointing.`,
      ],
    });
  }

  const presentIds = new Set([sad?.rosterId, sad2?.rosterId, smug?.rosterId]);
  if (!presentIds.has(team.rosterId)) {
    list.push({
      id: "gm",
      name: team.manager,
      role: `${team.name} GM`,
      look: gmLook(team),
      x: 975,
      mood: team.streak >= 3 ? "happy" : team.streak <= -3 ? "sad" : "neutral",
      behavior: "wander",
      range: 45,
      voice: "gm",
      lines: [
        `I came in for one beer. ${fanA} recognized me. It's been ${rec(team)} questions.`,
        a.mine[0] ? `Yes, I did "${cut(a.mine[0].headline, 70)}". It made sense at the time.` : `I didn't make any moves. You can't get roasted for nothing. ...Right?`,
        team.streak <= -2 ? `${-team.streak} straight. If my own fan gets cut off before I do, that's a statement.` : team.streak >= 2 ? `${team.streak} straight wins and I still have to pay for my own beer?` : `Rank ${team.rank}. Not a disaster. Not a parade. Just a guy at a bar.`,
        `Approval ${team.approval}%. ${team.approval < 40 ? "My dog wouldn't vote for me." : team.approval > 70 ? "Honestly, deserved." : "Could be worse. Could be on the dartboard."}`,
        `${rival.manager} is ${rec(rival)}. We are NOT friends tonight.`,
      ],
    });
  }

  if (sad2) {
    list.push({
      id: "sad2",
      name: sad2.manager,
      role: `${streakTag(sad2)} · also drowning`,
      look: gmLook(sad2),
      x: 1070,
      mood: "sad",
      behavior: "idle",
      facing: -1,
      voice: "gm",
      lines: [
        `${-sad2.streak} straight. ${sad?.manager ?? "Somebody"} has it worse and that's my only comfort.`,
        `${rec(sad2)}. I'm on the tab for ${plural(sad2.losses, "round")}. I can't afford my own losing.`,
        `I'm going to throw darts at ${hated.manager}'s face until I feel something.`,
        `Rank ${sad2.rank}. Put it on the specials board. Call it "The Rebuild."`,
      ],
    });
  }

  if (castoff) {
    const { player, dropper, owner, story } = castoff;
    const same = owner.rosterId === dropper.rosterId;
    list.push({
      id: "castoff",
      name: player.name,
      role: `cut by ${dropper.manager}`,
      look: playerLook(player, dropper),
      x: 1180,
      mood: "angry",
      behavior: "idle",
      facing: -1,
      voice: "player",
      lines: [
        `${dropper.manager} cut me. ${story.when}. I found out from the TV in this bar.`,
        same ? `Then ${dropper.manager} picked me back up. This is a toxic relationship.` : `${owner.manager} picked me up. Who looks like a dumbass now, ${dropper.manager}?`,
        `I'm not bitter. Moose, put "${player.name}" on the specials board. Make it a sour.`,
        `${dropper.name} is ${rec(dropper)}. Just saying. I'm not saying. I'm saying.`,
        `Drop me again. I dare you. I'll come back on waivers like a bad rash.`,
      ],
    });
  }

  return list;
}

function ordinal(n: number) {
  const t = n % 100;
  if (t >= 11 && t <= 13) return "th";
  return ["th", "st", "nd", "rd"][n % 10] ?? "th";
}

function script(ctx: RoomCtx) {
  const { team } = ctx;
  const a = analyse(ctx);
  const { rival, third, sad, smug, busiest, worst, signedCut } = a;
  const names = npcs(ctx);
  const nm = (id: string) => names.find((n) => n.id === id)?.name ?? "";
  const has = (id: string) => names.some((n) => n.id === id);
  const fanA = nm("fanA");
  const fanB = nm("fanB");
  const fanC = nm("fanC");
  const lines: { who: string; text: string }[] = [];
  const say = (who: string, text: string) => {
    if (has(who)) lines.push({ who, text });
  };

  const [s0, s1, s2] = a.stories;
  // The thing someone gets "cut" like, as a callback.
  const cutGuy = signedCut?.player ?? worst?.dropped[0];
  const cutBy = signedCut?.manager ?? (worst ? a.mgr(worst) : undefined);

  say("moose", s0 ? `Waiver report, since none of you can read. ${move(s0, a.mgr(s0))}.` : `Waiver report: nothing. Nobody moved. You're all cowards.`);
  if (s0) say("fanC", `${a.mgr(s0)}? Of course it was ${a.mgr(s0)}. Who else is awake at ${s0.when}?`);
  if (s1) say("moose", `${move(s1, a.mgr(s1))}. Sober, allegedly.`);
  if (s2) say("kevin", `And ${move(s2, a.mgr(s2))}. I have a spreadsheet. The spreadsheet is crying.`);
  say("kevin", `${busiest.manager}: ${plural(busiest.moves, "move")} in seven days. That's not a strategy, that's a nervous system.`);
  if (signedCut) {
    say("moose", `Headline of the night: "${cut(signedCut.story.headline, 110)}."`);
    say("fanA", signedCut.story.rosterId === team.rosterId ? `...That was us. Moose, I need something stronger.` : `Ha! ${signedCut.manager}, you clown!`);
  } else if (worst) {
    say("moose", `Worst move of the week: "${cut(worst.headline, 110)}."`);
    say("fanA", worst.rosterId === team.rosterId ? `...That was us, wasn't it. Moose, double.` : `Ha! ${a.mgr(worst)}, you clown!`);
  }

  // The real fight: followed team vs the team next to them in the standings.
  say("fanB", `Laugh it up, ${fanA}. ${team.name}: ${rec(team)}, rank ${team.rank}. Real proud.`);
  if (team.rank < rival.rank) {
    say("fanA", `We're rank ${team.rank}. You're rank ${rival.rank}. Learn to count, dumbass.`);
    say("fanB", `${rival.name} is ${rec(rival)}. That's one bad week from passing your sorry ass.`);
  } else {
    say("fanA", `You're ${rec(rival)}, rank ${rival.rank}. One spot above us, not on Mount fucking Olympus.`);
    say("fanB", `One spot is one spot. Enjoy the view from ${team.rank}${ordinal(team.rank)}.`);
  }
  if (team.streak >= 3) say("fanA", `${streakTag(team)}, baby! ${team.streak} straight! ${smug && smug.rosterId !== team.rosterId ? `Buy me a drink, ${smug.manager}!` : "Drinks on ME. Wait. No."}`);
  else if (team.streak <= -3) say("fanA", `...${-team.streak} straight losses. I've started rooting for the bye week.`);
  else say("fanA", `${streakTag(team)}. We're not hot, we're not cold. We're room temperature. Like this beer, Moose.`);
  say("moose", `Beer's fine. Your team is room temperature.`);

  if (smug) say("smug", `Next round's on me. ${sad && sad.rosterId !== smug.rosterId ? `Not you, ${sad.manager}.` : "Not you two."}`);
  if (sad) {
    say("sad", `${-sad.streak} straight losses. I came here so nobody would say "${rec(sad)}" to me.`);
    say("fanC", `${rec(sad)}!`);
    say("sad", `...Moose.`);
    say("moose", `I know. ${fanC}, one more record out of you and you're on the dartboard.`);
  }

  say("kevin", `Fun fact, ${team.name} is ${a.ptsRank(team)}${ordinal(a.ptsRank(team))} in points. ${third.name} is ${a.ptsRank(third)}${ordinal(a.ptsRank(third))}. I'm seeing two of each.`);
  say("fanC", `${third.name}, ${rec(third)}! ${third.rank === 1 ? "First place! Both of you shut up!" : "Nobody asked, but I'm saying it!"}`);
  say("fanB", `${fanA}'s GM has ${team.approval}% approval. Even ${fanA} doesn't approve.`);
  say("fanA", `Say that again and I'll shove this foam finger so far up your ass you'll be pointing at ${rival.manager} from the inside.`);
  say("moose", cutGuy ? `That's it. ${fanA}, you're cut off. Like ${cutGuy}.` : `That's it. ${fanA}, you're cut off.`);
  say("fanB", `HA! CUT OFF! Put his water on my tab, Moose. ${fanB} is a generous winner.`);
  say("fanA", cutBy ? `You can't cut me! I'm not on ${cutBy}'s roster!` : `You can't cut me! I'm a die-hard!`);
  say("moose", cutBy ? `Nobody stays on ${cutBy}'s roster long. Water. Now.` : `Die harder somewhere else. Water. Now.`);
  say("kevin", `Over-under on him getting cut back in: twenty minutes. Same as ${team.name} fixing anything.`);
  return lines;
}

/* ------------------------------------------------------------------ */
/* Overlays */
/* ------------------------------------------------------------------ */

function Fit({ x, y, size, max, fill, children, anchor = "start", weight }: { x: number; y: number; size: number; max: number; fill: string; children: string; anchor?: "start" | "middle" | "end"; weight?: number }) {
  const est = children.length * size * 0.46;
  return (
    <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} fontWeight={weight} style={BEBAS} textLength={est > max ? max : undefined} lengthAdjust="spacingAndGlyphs">
      {children}
    </text>
  );
}

const TV = { y: 50.6, h: 62, tv1: [434.5, 88.6], tv2: [547.7, 128], tv3: [701.7, 111.2] } as const;

function ScreenBase({ x, w, id, tint }: { x: number; w: number; id: string; tint: string }) {
  return (
    <>
      <clipPath id={id}>
        <rect x={x} y={TV.y} width={w} height={TV.h} />
      </clipPath>
      <rect x={x} y={TV.y} width={w} height={TV.h} fill={tint} />
      <rect x={x} y={TV.y} width={w} height={TV.h} fill="url(#bar-scan)" opacity={0.35} />
    </>
  );
}

function Background(ctx: RoomCtx) {
  const { team } = ctx;
  const a = analyse(ctx);
  const { rival, sad, smug, worst, signedCut, hated, tab } = a;
  const good = team.streak > 0;
  const bad = team.streak < 0;
  const accent = good ? "#22c55e" : bad ? "#ef4444" : "#facc15";

  // TV3 ticker
  const ticker = (a.stories.length ? a.stories.slice(0, 10).map((s) => s.headline.toUpperCase()) : ["NO MOVES THIS WEEK. EVERYONE IS ASLEEP."]).join("   •   ") + "   •   ";
  const tickW = ticker.length * 5.4;
  const tickDur = `${Math.max(20, tickW / 32)}s`;

  // TV2 worst move
  const worstLines = worst ? wrap(worst.headline.toUpperCase(), 30, 3) : ["NOBODY MOVED.", "COWARDS, ALL OF THEM."];

  // Specials
  const specials: { name: string; desc: string; price: string }[] = [];
  if (sad) specials.push({ name: `The ${-sad.streak}-Game Skid`, desc: `${sad.manager}'s usual. Well vodka, no hope.`, price: `$${-sad.streak}` });
  if (signedCut) specials.push({ name: `${signedCut.player} Revolving Door`, desc: `Signed, then cut by ${signedCut.manager}.`, price: "$0" });
  else if (worst?.dropped[0]) specials.push({ name: `The ${worst.dropped[0]} Sour`, desc: `Dropped by ${a.mgr(worst)}. Served neat.`, price: "$1" });
  if (good) specials.push({ name: `${team.name} Victory Lap`, desc: `${streakTag(team)}. Comes with a sparkler.`, price: `$${team.wins}` });
  else if (bad) specials.push({ name: `The ${rec(team)} Self-Pour`, desc: `For ${team.manager}. Rank ${team.rank}. Bottoms up.`, price: `$${team.losses}` });
  else specials.push({ name: `The ${rec(team)} Shrug`, desc: `${team.name}. Rank ${team.rank}. Tastes like nothing.`, price: "$5" });
  if (smug && specials.length < 4) specials.push({ name: `${smug.manager} Smug Mule`, desc: `${streakTag(smug)}. He's paying. Ask twice.`, price: "FREE" });
  const menu = specials.slice(0, 4);

  const [x1, w1] = TV.tv1;
  const [x2, w2] = TV.tv2;
  const [x3, w3] = TV.tv3;

  return (
    <>
      <image href="/art/bar.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />
      <defs>
        <pattern id="bar-scan" width={4} height={3} patternUnits="userSpaceOnUse">
          <rect width={4} height={1} fill="#000" />
        </pattern>
      </defs>

      {/* TV 1: followed team */}
      <ScreenBase x={x1} w={w1} id="bar-tv1" tint="#0b1220" />
      <g clipPath="url(#bar-tv1)">
        <rect x={x1} y={TV.y} width={w1} height={11} fill={accent} />
        <Fit x={x1 + w1 / 2} y={TV.y + 9} size={10} max={w1 - 6} fill={INK} anchor="middle">{`FOLLOWING: ${team.name.toUpperCase()}`}</Fit>
        <text x={x1 + w1 / 2} y={TV.y + 38} fontSize={28} fill="#fff" textAnchor="middle" style={BEBAS}>{rec(team)}</text>
        <Fit x={x1 + w1 / 2} y={TV.y + 50} size={10} max={w1 - 6} fill={accent} anchor="middle">{`RANK #${team.rank} · ${streakTag(team)} · ${team.approval}% APPROVAL`}</Fit>
        <Fit x={x1 + w1 / 2} y={TV.y + 59} size={8} max={w1 - 6} fill="#94a3b8" anchor="middle">{team.status.toUpperCase()}</Fit>
        <circle className="blink" cx={x1 + 5} cy={TV.y + 16} r={2} fill="#ef4444" />
      </g>

      {/* TV 2: worst move of the week */}
      <ScreenBase x={x2} w={w2} id="bar-tv2" tint="#3b0a0a" />
      <g clipPath="url(#bar-tv2)">
        <rect x={x2} y={TV.y} width={w2} height={13} fill="#dc2626" />
        <text className="blink" x={x2 + w2 / 2} y={TV.y + 11} fontSize={12} fill="#fff" textAnchor="middle" style={BEBAS}>WORST MOVE OF THE WEEK</text>
        {worstLines.map((l, i) => (
          <Fit key={i} x={x2 + w2 / 2} y={TV.y + 25 + i * 11} size={10} max={w2 - 8} fill="#fde68a" anchor="middle">{l}</Fit>
        ))}
        {worst && <Fit x={x2 + w2 / 2} y={TV.y + 59} size={8} max={w2 - 8} fill="#fca5a5" anchor="middle">{`${worst.team.toUpperCase()} · ${worst.when.toUpperCase()}`}</Fit>}
      </g>

      {/* TV 3: news ticker + rivalry */}
      <ScreenBase x={x3} w={w3} id="bar-tv3" tint="#0a1a3b" />
      <g clipPath="url(#bar-tv3)">
        <Fit x={x3 + 4} y={TV.y + 11} size={10} max={w3 - 8} fill="#93c5fd">{`TALE OF THE TAPE`}</Fit>
        <Fit x={x3 + 4} y={TV.y + 24} size={10} max={w3 - 34} fill="#fff">{cut(team.name.toUpperCase(), 20)}</Fit>
        <text x={x3 + w3 - 4} y={TV.y + 24} fontSize={10} fill={accent} textAnchor="end" style={BEBAS}>{rec(team)}</text>
        <Fit x={x3 + 4} y={TV.y + 36} size={10} max={w3 - 34} fill="#fff">{cut(rival.name.toUpperCase(), 20)}</Fit>
        <text x={x3 + w3 - 4} y={TV.y + 36} fontSize={10} fill="#cbd5e1" textAnchor="end" style={BEBAS}>{rec(rival)}</text>
        <rect x={x3} y={TV.y + 44} width={w3} height={18} fill="#facc15" />
        <rect x={x3} y={TV.y + 44} width={26} height={18} fill="#dc2626" />
        <g clipPath="url(#bar-tv3t)">
          <g>
            <animateTransform attributeName="transform" type="translate" from="0 0" to={`${-tickW} 0`} dur={tickDur} repeatCount="indefinite" />
            {[0, 1, 2].map((k) => (
              <text key={k} x={x3 + 28 + k * tickW} y={TV.y + 57} fontSize={11} fill={INK} style={BEBAS} textLength={tickW} lengthAdjust="spacingAndGlyphs">
                {ticker}
              </text>
            ))}
          </g>
        </g>
        <clipPath id="bar-tv3t">
          <rect x={x3 + 26} y={TV.y + 44} width={w3 - 26} height={18} />
        </clipPath>
        <text x={x3 + 13} y={TV.y + 57} fontSize={10} fill="#fff" textAnchor="middle" style={BEBAS}>LIVE</text>
      </g>

      {/* TV 4: a small wall TV over the pictures (drawn), showing the tab leader in shame */}
      <g>
        <line x1={896} y1={136} x2={896} y2={146} stroke={INK} strokeWidth={4} />
        <rect x={856} y={144} width={80} height={58} rx={4} fill="#111827" stroke={INK} strokeWidth={3} />
        <rect x={861} y={149} width={70} height={46} fill="#14532d" />
        <rect x={861} y={149} width={70} height={46} fill="url(#bar-scan)" opacity={0.35} />
        <Fit x={896} y={160} size={9} max={64} fill="#bbf7d0" anchor="middle">{`LEAGUE LEADER`}</Fit>
        <Fit x={896} y={175} size={13} max={64} fill="#fff" anchor="middle">{a.leader.manager.toUpperCase()}</Fit>
        <Fit x={896} y={189} size={10} max={64} fill="#facc15" anchor="middle">{`${rec(a.leader)} · ${streakTag(a.leader)}`}</Fit>
      </g>

      {/* Chalkboard specials */}
      <g transform="rotate(-1.5 180 180)">
        <line x1={180} y1={112} x2={140} y2={128} stroke={INK} strokeWidth={1.5} />
        <line x1={180} y1={112} x2={220} y2={128} stroke={INK} strokeWidth={1.5} />
        <circle cx={180} cy={112} r={2.5} fill="#a16207" stroke={INK} strokeWidth={1} />
        <rect x={114} y={124} width={132} height={122} rx={3} fill="#7c4a1e" stroke={INK} strokeWidth={3} />
        <rect x={120} y={130} width={120} height={110} fill="#1c2b24" stroke={INK} strokeWidth={1.5} />
        <text x={180} y={145} fontSize={14} fill="#fef9c3" textAnchor="middle" style={BEBAS}>TONIGHT&apos;S SPECIALS</text>
        <line x1={128} y1={149} x2={232} y2={149} stroke="#fef9c3" strokeWidth={0.8} strokeDasharray="3 2" opacity={0.7} />
        {menu.map((m, i) => {
          const y = 162 + i * (menu.length > 3 ? 20 : 26);
          return (
            <g key={i}>
              <Fit x={125} y={y} size={10} max={88} fill={["#f9a8d4", "#93c5fd", "#fde047", "#86efac"][i]}>{m.name.toUpperCase()}</Fit>
              <text x={235} y={y} fontSize={10} fill="#fef9c3" textAnchor="end" style={BEBAS}>{m.price}</text>
              <Fit x={125} y={y + 8} size={7} max={108} fill="#e5e7eb">{m.desc}</Fit>
            </g>
          );
        })}
      </g>

      {/* The tab / IOU */}
      <g transform="rotate(2 1005 60)">
        <rect x={948} y={22} width={116} height={84} fill="#fef3c7" stroke={INK} strokeWidth={2} />
        <circle cx={1006} cy={27} r={3} fill="#dc2626" stroke={INK} strokeWidth={1} />
        <text x={1006} y={41} fontSize={12} fill="#7f1d1d" textAnchor="middle" style={BEBAS}>THE TAB · 1 ROUND PER LOSS</text>
        <line x1={953} y1={44} x2={1059} y2={44} stroke="#7f1d1d" strokeWidth={0.8} />
        {tab.map((t, i) => {
          const me = t.rosterId === team.rosterId;
          const y = 55 + i * 11;
          return (
            <g key={t.rosterId}>
              {me && <rect x={951} y={y - 8.5} width={110} height={10.5} fill="#fca5a5" opacity={0.6} />}
              <Fit x={954} y={y} size={9} max={74} fill={INK}>{t.manager}</Fit>
              <text x={1058} y={y} fontSize={9} fill="#b91c1c" textAnchor="end" style={BEBAS}>{`OWES ${t.losses}`}</text>
            </g>
          );
        })}
      </g>

      {/* Dartboard: lowest approval manager */}
      <g>
        <clipPath id="bar-dart">
          <circle cx={1019} cy={150} r={20} />
        </clipPath>
        <circle cx={1019} cy={150} r={21} fill="#f8fafc" stroke={INK} strokeWidth={2} />
        {hated.avatar ? (
          <image href={hated.avatar} x={999} y={130} width={40} height={40} preserveAspectRatio="xMidYMid slice" clipPath="url(#bar-dart)" />
        ) : (
          <text x={1019} y={158} fontSize={22} fill="#64748b" textAnchor="middle" style={BEBAS}>?</text>
        )}
        <circle cx={1019} cy={150} r={21} fill="none" stroke={INK} strokeWidth={2} />
        {[
          [1012, 143, -30],
          [1027, 156, 20],
          [1021, 139, -60],
        ].map(([dx, dy, rot], i) => (
          <g key={i} transform={`translate(${dx} ${dy}) rotate(${rot})`}>
            <line x1={0} y1={0} x2={14} y2={-6} stroke={INK} strokeWidth={2} />
            <path d="M12 -5 l6 -6 l1 4 z" fill="#ef4444" stroke={INK} strokeWidth={0.8} />
          </g>
        ))}
        <rect x={980} y={186} width={78} height={14} rx={2} fill="#dc2626" stroke={INK} strokeWidth={1.5} />
        <Fit x={1019} y={197} size={10} max={72} fill="#fff" anchor="middle">{`${hated.manager.toUpperCase()} · ${hated.approval}%`}</Fit>
      </g>

      {/* Flickering neon: the followed team's streak */}
      <g className={team.streak <= -3 ? "blink" : undefined}>
        <Fit x={380} y={36} size={16} max={130} fill={accent} anchor="middle">{good ? `${streakTag(team)} ON TAP` : bad ? `${streakTag(team)} · LAST CALL` : "HAPPY HOUR"}</Fit>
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
  doors: [{ x: 70, to: "hub", label: "Main Street" }],
  blurb: (ctx) => {
    const a = analyse(ctx);
    const parts = [
      a.sad ? `${a.sad.manager} is drowning an ${streakTag(a.sad)}` : "Nobody's drowning anything yet",
      a.smug ? `${a.smug.manager} is buying rounds on a ${streakTag(a.smug)}` : "nobody's buying",
      `and ${ctx.team.name} (${rec(ctx.team)}) is on tonight's specials board.`,
    ];
    return `${parts[0]}, ${parts[1]}, ${parts[2]}`;
  },
  npcs,
  script,
  Background,
};

export default room;
