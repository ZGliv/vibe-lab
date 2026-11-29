import type { Player, Story, Team, WorldData } from "../../types";

/**
 * Trash talk for the clubhouse. Every line is built from real league data (records, streaks, ranks,
 * lineups and roster moves from Sleeper). Players roast their own manager no matter what, and take
 * shots at the rest of the league. Teams are always referred to by manager, never by team name.
 *
 * Picking is deterministic: each player gets his own shuffled order of every line that applies to
 * him (seeded from his id), and tap N reads entry N, so repeat taps never repeat until the bank runs out.
 */

// ------------------------------------------------------------------ helpers

export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: T[], seed: number): T[] {
  const out = [...items];
  const r = rng(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

const list = (names: string[], max = 2) => {
  const n = names.slice(0, max);
  if (n.length <= 1) return n[0] ?? "";
  return `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const ROLE: Record<string, string> = {
  QB: "quarterback",
  RB: "running back",
  WR: "receiver",
  TE: "tight end",
  K: "kicker",
  DEF: "defense",
};

export const POS_ORDER = ["QB", "RB", "WR", "TE", "K", "DEF"];

export const isDefense = (p: Player) => p.pos === "DEF" || !/^\d+$/.test(p.id);

const SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i;
function lastName(p: Player) {
  if (isDefense(p)) return p.name;
  const parts = p.name.split(/\s+/).filter((w) => !SUFFIX.test(w));
  return parts[parts.length - 1] ?? p.name;
}

/** "Name" for a player, or "the X defense" for a team defence. */
const who = (p: Player) => (isDefense(p) ? `the ${p.name} defense` : p.name);

// ------------------------------------------------------------------ context

type Rival = {
  M: string;
  rec: string;
  wins: number;
  losses: number;
  rk: string;
  rank: number;
  streak: number;
  moves: number;
  pts: string;
};

type Move = { when: string; added: string[]; dropped: string[] };

export type Ctx = {
  me: string;
  last: string;
  role: string;
  nfl: string;
  def: boolean;
  starter: boolean;
  M: string;
  rec: string;
  wins: number;
  losses: number;
  winning: boolean;
  losing: boolean;
  even: boolean;
  streak: number;
  rank: number;
  rk: string;
  pts: string;
  ptsRk: string;
  ptsRank: number;
  moves: number;
  bench: number;
  /** Bench player: who starts ahead of him at his position. */
  ahead: string | null;
  aheadOne: string | null;
  /** Starter: who sits behind him at his position. */
  behind: string | null;
  behindOne: string | null;
  /** Some other starter on the team (for comparisons). */
  mate: string | null;
  /** This player was just picked up by this team. */
  added: { when: string; replaced: string | null } | null;
  /** Other players this manager recently added and dropped. */
  adds: string[];
  drops: string[];
  /** Somebody this manager signed and cut in the same window. */
  churn: string | null;
  up: Rival | null;
  down: Rival | null;
  leader: Rival | null;
  cellar: Rival | null;
  busiest: Rival | null;
  isLeader: boolean;
  isCellar: boolean;
  isBusiest: boolean;
  week: number;
  teams: number;
};

const fmtPts = (n: number) => Math.round(n).toLocaleString("en-US");

function rival(t: Team): Rival {
  return {
    M: t.manager,
    rec: `${t.wins}-${t.losses}`,
    wins: t.wins,
    losses: t.losses,
    rk: ordinal(t.rank),
    rank: t.rank,
    streak: t.streak,
    moves: t.moves,
    pts: fmtPts(t.points),
  };
}

function movesOf(stories: Story[], t: Team): Move[] {
  return stories
    .filter((s) => s.rosterId === t.rosterId)
    .map((s) => ({ when: s.when, added: s.added, dropped: s.dropped }));
}

const uniq = (a: string[]) => [...new Set(a)];

function pickBy<T>(items: T[], seed: string): T | null {
  return items.length ? items[hash(seed) % items.length] : null;
}

export function buildCtx(data: WorldData, team: Team, p: Player): Ctx {
  const teams = data.teams;
  const byRank = (r: number) => teams.find((t) => t.rank === r) ?? null;
  const ptsRank = [...teams].sort((a, b) => b.points - a.points).findIndex((t) => t.rosterId === team.rosterId) + 1;
  const samePos = team.players.filter((o) => o.id !== p.id && o.pos === p.pos);
  const ahead = !p.starter ? samePos.filter((o) => o.starter).map(who) : [];
  const behind = p.starter ? samePos.filter((o) => !o.starter).map(who) : [];
  const otherStarters = team.players.filter((o) => o.starter && o.id !== p.id && o.pos !== p.pos).map(who);

  const moves = movesOf(data.stories, team);
  const mine = moves.find((m) => m.added.includes(p.name));
  const adds = uniq(moves.flatMap((m) => m.added)).filter((n) => n !== p.name);
  const drops = uniq(moves.flatMap((m) => m.dropped)).filter((n) => n !== p.name);
  const churn = adds.find((n) => drops.includes(n)) ?? null;

  const up = byRank(team.rank - 1);
  const down = byRank(team.rank + 1);
  const leader = byRank(1);
  const cellar = byRank(teams.length);
  const maxMoves = Math.max(0, ...teams.map((t) => t.moves));
  const busiest = maxMoves > 0 ? (teams.find((t) => t.moves === maxMoves) ?? null) : null;

  return {
    me: who(p),
    last: lastName(p),
    role: ROLE[p.pos] ?? p.pos,
    nfl: p.nfl ?? "free agent",
    def: isDefense(p),
    starter: p.starter,
    M: team.manager,
    rec: `${team.wins}-${team.losses}`,
    wins: team.wins,
    losses: team.losses,
    winning: team.wins > team.losses,
    losing: team.wins < team.losses,
    even: team.wins === team.losses,
    streak: team.streak,
    rank: team.rank,
    rk: ordinal(team.rank),
    pts: fmtPts(team.points),
    ptsRk: ordinal(ptsRank),
    ptsRank,
    moves: team.moves,
    bench: team.players.filter((o) => !o.starter).length,
    ahead: ahead.length ? list(ahead) : null,
    aheadOne: ahead[0] ?? null,
    behind: behind.length ? list(behind) : null,
    behindOne: behind[0] ?? null,
    mate: pickBy(otherStarters, `${p.id}:mate`),
    added: mine ? { when: mine.when, replaced: mine.dropped[0] ?? null } : null,
    adds,
    drops,
    churn,
    up: up && up.rosterId !== team.rosterId ? rival(up) : null,
    down: down && down.rosterId !== team.rosterId ? rival(down) : null,
    leader: leader && leader.rosterId !== team.rosterId ? rival(leader) : null,
    cellar: cellar && cellar.rosterId !== team.rosterId ? rival(cellar) : null,
    busiest: busiest && busiest.rosterId !== team.rosterId ? rival(busiest) : null,
    isLeader: team.rank === 1,
    isCellar: team.rank === teams.length,
    isBusiest: !!busiest && busiest.rosterId === team.rosterId,
    week: data.week,
    teams: teams.length,
  };
}

type Tpl = (c: Ctx) => unknown;

// ------------------------------------------------------------------ openers (first thing he says)

const OPENERS: Tpl[] = [
  (c) => c.winning && `We're ${c.rec} in spite of ${c.M}, not because of him. I want that in writing.`,
  (c) => c.winning && `${c.rec}. You know how hard it is to win ${c.wins} games with ${c.M} pushing the buttons? We are carrying a grown man.`,
  (c) => c.winning && `Everybody sees ${c.rec} and thinks ${c.M} is a genius. ${c.M} is a dumbass with a good wifi signal.`,
  (c) => c.winning && `${c.M} acts like he built this ${c.rec} team. He didn't build shit. We showed up and he took credit.`,
  (c) => c.winning && `${c.rk} place and ${c.M} still manages like we're in a relegation fight. Calm the fuck down, man.`,
  (c) => c.winning && `If ${c.M} lifts a trophy at ${c.rec}, I want my name engraved bigger than his. He was a passenger.`,
  (c) => c.winning && `${c.rec} and I still get anxiety every time ${c.M} opens the app. One wrong tap and we're cooked.`,
  (c) => c.losing && `${c.rec}. ${c.rec}! ${c.M} has managed this roster like it owes him money.`,
  (c) => c.losing && `We're ${c.rk} out of ${c.teams}. ${c.M} looked at a ${c.rec} record and thought, "you know what this needs? More of me."`,
  (c) => c.losing && `${c.wins} wins, ${c.losses} losses. ${c.M} isn't managing a fantasy team, he's running a fire sale nobody asked for.`,
  (c) => c.losing && `I've been on some bad teams. None of them were ${c.rec} with a guy like ${c.M} in charge.`,
  (c) => c.losing && `${c.rec}, ${c.rk} place, and ${c.M} still sets lineups like he's a contender. Delusional bastard.`,
  (c) => c.losing && `Ask ${c.M} about our ${c.rec} record and he'll say "variance." It's not variance. It's you, buddy.`,
  (c) => c.even && `${c.rec}. Perfectly mediocre. ${c.M} found the exact middle of the league and set up a tent.`,
  (c) => c.even && `We're ${c.rec}, which means ${c.M} has been exactly as useful as a coin flip. Except a coin never benched anybody out of spite.`,
  (c) => c.starter && `I'm in ${c.M}'s starting lineup, which is like being the nicest room in a burning house. We're ${c.rec}.`,
  (c) => c.starter && `Yeah, ${c.M} starts me. Even he couldn't fuck that one up. Give him time though.`,
  (c) => !c.starter && c.ahead && `${c.M} is starting ${c.ahead} over me. Over ME. Write that down next to "${c.rec}" and see if you find a pattern.`,
  (c) => !c.starter && c.losing && `I'm on ${c.M}'s bench. ${c.M}! The man is ${c.rec} and he's out here benching people like he's got options.`,
  (c) => c.added && `${c.M} picked me up ${c.added.when}. I've been here five minutes and I already want a trade.`,
  (c) => `${c.last} here. Plays for ${c.nfl}, belongs to ${c.M}, and only one of those things is embarrassing.`,
  (c) => `My fantasy manager is ${c.M}. I tell people that and they hug me. Strangers. They just hug me.`,
  (c) => `You want to talk to me? Fine. But first: fuck ${c.M}. Okay. Now we can talk.`,
  (c) => `Being owned by ${c.M} is like being on a group project where the other guy keeps pressing "submit."`,
];

// ------------------------------------------------------------------ the bank

const BANK: Tpl[] = [
  // ---- the manager, winning
  (c) => c.winning && `Every week ${c.M} sets a lineup like he's doing it with his elbows, and every week we bail his ass out. ${c.rec}.`,
  (c) => c.winning && `We're ${c.rec}. If ${c.M} had stayed off the app all year we'd be undefeated. Prove me wrong.`,
  (c) => c.winning && `${c.M} wins one week and starts posting like he invented football. Sit down. It's ${c.rec}, not a moon landing.`,
  (c) => c.winning && `The ${c.rec} record is ours. The near-heart-attacks every Sunday? Those are ${c.M}'s.`,
  (c) => c.winning && `People keep congratulating ${c.M}. Congratulate the roster. ${c.M} congratulates himself enough for all of us.`,
  (c) => c.winning && `${c.M} is ${c.rec} the way a drunk guy wins at blackjack. Doesn't know why, won't stop talking about it.`,
  (c) => c.winning && `${c.rk} place. And somehow ${c.M} still makes it feel like we're one bad click away from ${ordinal(c.teams)}.`,
  (c) => c.winning && `You're welcome, ${c.M}. That's it. That's the whole speech. ${c.rec}, you're welcome.`,
  // ---- the manager, losing
  (c) => c.losing && `${c.rec}. ${c.M} should be legally barred from touching a lineup.`,
  (c) => c.losing && `We're ${c.rec} and ${c.M} still thinks he's one move away. He is. One move. Resigning.`,
  (c) => c.losing && `${c.losses} losses. ${c.M} has lost more than he's won and somehow still has opinions.`,
  (c) => c.losing && `You ever been ${c.rec}? It's quiet. It's cold. And ${c.M} keeps tinkering like the thermostat's the problem.`,
  (c) => c.losing && `${c.M} manages this team like he's trying to get fired from a job he doesn't get paid for.`,
  (c) => c.losing && `${c.rk} in a ${c.teams}-team league. ${c.M}, buddy, the app has an "autopilot." Use it. Please.`,
  (c) => c.losing && `Every time ${c.M} says "this is our week," we lose. That's how we got to ${c.losses} losses. He jinxes us with his mouth.`,
  (c) => c.losing && `${c.rec} isn't a record, it's a cry for help, and ${c.M} is the one who should be crying.`,
  // ---- the manager, any record
  (c) => `${c.M} makes decisions like he's flipping a coin, except the coin would've had a better season.`,
  (c) => `Every Sunday I look up at the sky and say "why ${c.M}?" The sky never answers. The sky just shows me ${c.rec}.`,
  (c) => `If ${c.M} ran a lemonade stand he'd bench the lemons.`,
  (c) => `${c.M} has the football instincts of a lawn chair. I've met the lawn chair. It's a better manager.`,
  (c) => `I'd rather be managed by a Magic 8-Ball than ${c.M}. At least the 8-Ball admits "ask again later."`,
  (c) => `${c.M} thinks he's playing chess. He's playing checkers. Badly. Against himself. And he's ${c.rec}.`,
  (c) => `My agent asked how it's going with ${c.M}. I sent him a picture of a dumpster. He understood.`,
  (c) => `I swear, ${c.M} sets his lineup with his eyes closed and his thumb on whatever's closest.`,
  (c) => `${c.M} keeps calling it "the process." The process is shit. The process is ${c.rec}.`,
  (c) => `I've never met ${c.M}. I don't need to. I've seen his lineups. I know everything about him I need to know.`,
  (c) => `${c.M} is the kind of manager who checks the score once, panics, and makes it worse.`,
  (c) => `If confidence won fantasy leagues, ${c.M} would be undefeated. Instead it's ${c.rec}, which tracks.`,
  (c) => `Week ${c.week}, and ${c.M} still hasn't figured out what any of us are for.`,
  (c) => `They say every team takes on the personality of its manager. That's why we're ${c.rec} and nervous.`,
  (c) => `${c.M} gets one decision right and I hear about it for a month. Gets ten wrong and suddenly it's "variance."`,
  (c) => `Do not let ${c.M} tell you he has a plan. I've seen the plan. It's a napkin that says "vibes."`,
  (c) => `${c.M} manages like a guy merging onto the highway at 20 miles an hour. Technically moving. Terrifying for everybody.`,
  (c) => `Me and the boys have a group chat. It's called "Get Us Away From ${c.M}." It's very active.`,
  // ---- streaks
  (c) => c.streak >= 2 && `We've won ${c.streak} straight and ${c.M} is walking around like a genius. Broken clocks win streaks too, apparently.`,
  (c) => c.streak >= 2 && `${c.streak} in a row. The secret? ${c.M} got distracted and stopped touching shit.`,
  (c) => c.streak >= 4 && `${c.streak}-game win streak. If ${c.M} jinxes this I will personally fumble on purpose. Kidding. Mostly.`,
  (c) => c.streak === 1 && `We won last time out. One. ${c.M} is already calling it "momentum." Settle down.`,
  (c) => c.streak <= -2 && `${-c.streak} straight losses. ${c.M} keeps saying "we're due." We're not due. We're done.`,
  (c) => c.streak <= -2 && `Lost ${-c.streak} in a row. At this point the losing streak is the only thing ${c.M} has been consistent at.`,
  (c) => c.streak <= -4 && `${-c.streak} straight L's. ${c.M} isn't in a slump, he's in a sinkhole, and he brought all of us down with him.`,
  (c) => c.streak <= -6 && `${-c.streak} losses in a row. I've seen more fight from a parking ticket. ${c.M}, wake the fuck up.`,
  (c) => c.streak === -1 && `We lost the last one and ${c.M} took it personally. Good. He should. It was his fault.`,
  // ---- rank and points
  (c) => c.isLeader && `We're first in the league and ${c.M} is still the weakest link on this roster. And he's not even ON the roster.`,
  (c) => c.isLeader && `Number one. ${c.M} will tell you it's skill. I'll tell you it's the ${c.bench} guys on the bench keeping him from ruining it.`,
  (c) => c.isCellar && `Dead last. ${c.rk} of ${c.teams}. ${c.M} turned a fantasy team into a cautionary tale.`,
  (c) => c.isCellar && `Last place. Every other manager in this league looks at ${c.M} and feels better about themselves. That's his gift to the community.`,
  (c) => c.rank <= 3 && !c.isLeader && `${c.rk} place. Good enough to make ${c.M} cocky, not good enough to make him right.`,
  (c) => c.rank > 3 && c.rank < c.teams - 2 && `${c.rk} place. Not good, not bad, just ${c.M}: aggressively forgettable.`,
  (c) => c.rank >= c.teams - 2 && !c.isCellar && `${c.rk} of ${c.teams}. ${c.M} has us one bad week from the basement and he's still redecorating.`,
  (c) => `${c.pts} points this season, ${c.ptsRk} in the league. Every one of them scored by us. ${c.M} has zero.`,
  (c) => c.ptsRank <= 3 && c.rank > c.ptsRank && `We're ${c.ptsRk} in points but ${c.rk} in the standings. Explain that, ${c.M}. You can't. It's you.`,
  (c) => c.ptsRank > c.teams / 2 && `${c.ptsRk} in points. ${c.M} built an offense that scores like a high-school JV team in the rain.`,
  (c) => c.ptsRank <= 3 && `${c.ptsRk} in total points and ${c.M} still sweats every lineup lock like it's a bomb defusal.`,
  // ---- starters
  (c) => c.starter && `${c.M} starts me every week. Smart. It's the only part of his job a golden retriever could also do.`,
  (c) => c.starter && `I'm a starter. ${c.M} reminds me like it's a favor. Bro, it's not a favor, it's the bare minimum.`,
  (c) => c.starter && `Being a starter for ${c.M} is like being the designated driver for a guy who keeps grabbing the wheel.`,
  (c) => c.starter && c.behind && `${c.M} starts me over ${c.behind}. Correct call. I've watched him think about it, though, and that scares me.`,
  (c) => c.starter && c.behindOne && `I start, ${c.behindOne} sits. ${c.behindOne} keeps asking what he did wrong. I tell him: "you got rostered by ${c.M}."`,
  (c) => c.starter && c.behindOne && `${c.M} has ${c.behindOne} on the bench at ${c.role} behind me. Every week I check to make sure he didn't flip us. Every. Week.`,
  (c) => c.starter && c.mate && `Me and ${c.mate} are starting. We're basically the adults in ${c.M}'s house.`,
  (c) => c.starter && c.mate && `${c.mate} and I have a pact: no eye contact with ${c.M} until the season's over.`,
  (c) => c.starter && `I'm in the lineup. Do I trust ${c.M} to keep me there? I trust ${c.M} the way I trust gas station sushi.`,
  // ---- bench
  (c) => !c.starter && c.ahead && `${c.M} is starting ${c.ahead} instead of me. I'm on the bench like a fucking spare tire.`,
  (c) => !c.starter && c.ahead && `Benched behind ${c.ahead}. I'm not mad. I'm keeping receipts.`,
  (c) => !c.starter && c.aheadOne && `${c.M} looked at me, looked at ${c.aheadOne}, and chose ${c.aheadOne} with his whole chest. Bold. Stupid. Bold.`,
  (c) => !c.starter && c.aheadOne && `No disrespect to ${c.aheadOne}. Full disrespect to ${c.M} for the decision.`,
  (c) => !c.starter && c.aheadOne && `${c.aheadOne} starts, I sit, and we're ${c.rec}. I'm just saying the numbers out loud, ${c.M}.`,
  (c) => !c.starter && c.aheadOne && `Every week I check the lineup hoping ${c.M} came to his senses. Every week it's ${c.aheadOne}. Every week I die a little.`,
  (c) => !c.starter && `I'm one of ${c.bench} guys on ${c.M}'s bench. We've started a union. Our first demand is a new manager.`,
  (c) => !c.starter && `Bench life with ${c.M}: you sit, you watch him make the wrong call, you sit some more.`,
  (c) => !c.starter && `${c.M} has me riding pine. I should be getting a per diem for this shit.`,
  (c) => !c.starter && `I'm on the bench so ${c.M} can "keep his options open." His options are ${c.rec}. Open them wider.`,
  (c) => !c.starter && c.winning && `We're ${c.rec} and I'm benched. ${c.M} thinks he's winning because of the lineup. He's winning DESPITE it.`,
  (c) => !c.starter && c.losing && `We're ${c.rec} and I'm benched. You're ${c.rec}, ${c.M}! What exactly are you protecting?`,
  (c) => !c.starter && c.def && `${c.M} benched an entire NFL defense. Eleven grown men on his bench. That's a hostage situation.`,
  (c) => !c.starter && c.role === "kicker" && c.aheadOne && `${c.M} rostered two kickers and benched me. Who does that? Who carries a spare kicker?`,
  // ---- being added
  (c) => c.added && `Got signed ${c.added.when}. The welcome packet was a sticky note: "it's ${c.M}, sorry."`,
  (c) => c.added?.replaced && `${c.M} cut ${c.added.replaced} to make room for me. Nobody won that deal. Especially not us.`,
  (c) => c.added?.replaced && `I replaced ${c.added.replaced}. ${c.M} said "upgrade." I've seen how he treats upgrades. I'm packing light.`,
  (c) => c.added && `${c.M} added me and I've been checking the waiver wire every hour to see if he's already looking to dump me.`,
  (c) => c.added && `New guy here. Already learned the first rule of ${c.M}'s roster: don't unpack.`,
  (c) => c.added && c.losing && `${c.M} picked me up at ${c.rec} like I'm going to fix that. I'm one dude. You need a whole new front office.`,
  (c) => c.added && c.winning && `Joined a ${c.rec} team, thought "nice." Then I met ${c.M}. Not nice.`,
  // ---- the manager's moves
  (c) => c.drops[0] && `${c.M} dropped ${c.drops[0]}. Didn't call. Didn't text. Just a push notification. Cold-blooded coward.`,
  (c) => c.drops[0] && `I saw what happened to ${c.drops[0]}. One day you're on ${c.M}'s roster, next day you're on waivers. I sleep with one eye open.`,
  (c) => c.drops.length >= 2 && `${c.M} has cut ${list(c.drops)} lately. That's not a roster, that's a revolving door with a guy screaming next to it.`,
  (c) => c.adds[0] && `${c.M} went out and got ${c.adds[0]}. Brilliant. Another victim.`,
  (c) => c.adds.length >= 2 && `${c.M} added ${list(c.adds)}. He's not building a team, he's collecting Pokémon.`,
  (c) => c.adds[0] && c.drops[0] && `${c.M} swapped ${c.drops[0]} for ${c.adds[0]} like that was going to fix ${c.rec}. Rearranging deck chairs, buddy.`,
  (c) => c.churn && `${c.M} signed ${c.churn} and then cut him. Same week. Commitment issues, but make it fantasy football.`,
  (c) => c.churn && `Remember ${c.churn}? ${c.M} doesn't. Signed him, cut him, forgot him. I'm next. I can feel it.`,
  (c) => c.moves >= 3 && `${c.moves} roster moves this week. ${c.M} treats the waiver wire like a slot machine and he's out of quarters.`,
  (c) => c.moves >= 2 && `${c.M} made ${c.moves} moves this week. Every time my phone buzzes I assume I've been cut.`,
  (c) => c.moves === 1 && `${c.M} made exactly one move this week, and I promise you he thought about it for four seconds.`,
  (c) => c.moves === 0 && `${c.M} made zero moves this week. Zero. At ${c.rec}. He's not managing, he's hibernating.`,
  (c) => c.moves === 0 && c.losing && `${c.rec} and ${c.M} made no moves this week. The ship is sinking and he's lying on the deck working on his tan.`,
  (c) => c.isBusiest && `${c.M} leads the whole league in roster moves. ${c.moves} of them. Quantity is not a strategy, dipshit.`,
  // ---- rivals one place up / down
  (c) => c.up && `${c.up.M} is one spot ahead of us at ${c.up.rec}. ${c.up.M}! That's what ${c.M} has reduced us to: looking up at ${c.up.M}.`,
  (c) => c.up && `We're chasing ${c.up.M} for ${c.up.rk}. If ${c.M} doesn't fuck it up, we catch him. So we're not catching him.`,
  (c) => c.up && c.up.streak <= -2 && `${c.up.M} has lost ${-c.up.streak} straight and is STILL ahead of us. Let that sink in, ${c.M}.`,
  (c) => c.up && c.up.moves >= 2 && `${c.up.M} made ${c.up.moves} moves this week and he's ahead of us. At least he's trying, ${c.M}. Try something.`,
  (c) => c.down && `The only thing between us and ${c.down.M} is ${c.M} keeping his hands off the lineup. So we're screwed.`,
  (c) => c.down && `${c.down.M} is right behind us at ${c.down.rec}. I can hear him breathing. ${c.M} can't, because ${c.M} doesn't check anything.`,
  (c) => c.down && c.down.streak >= 2 && `${c.down.M} has won ${c.down.streak} straight and he's coming for our spot. ${c.M} is doing nothing about it. Classic.`,
  (c) => c.down && c.down.streak <= -2 && `${c.down.M} has dropped ${-c.down.streak} in a row and is right behind us. Somehow ${c.M} will still find a way to let him pass.`,
  (c) => c.up && c.down && `${c.up.M} above, ${c.down.M} below, and ${c.M} in the middle, sandwiched like the soggy part of a hoagie.`,
  // ---- the league leader
  (c) => c.leader && `${c.leader.M} is ${c.leader.rec} and on top. ${c.M} should send him a fruit basket and an apology for wasting his time.`,
  (c) => c.leader && c.winning && `We're ${c.rec}, sure. ${c.leader.M} is ${c.leader.rec}. ${c.M}, you're not the main character. You're the sidekick who dies.`,
  (c) => c.leader && c.losing && `${c.leader.M} is ${c.leader.rec}. We're ${c.rec}. Same league, same rules. Different brain.`,
  (c) => c.leader && c.leader.streak >= 3 && `${c.leader.M} has won ${c.leader.streak} straight. Meanwhile ${c.M} is out here googling "is a bye week bad."`,
  (c) => c.leader && `I'd crawl across broken glass to get traded to ${c.leader.M}. I'd settle for anyone. Anyone but ${c.M}.`,
  (c) => c.leader && `${c.leader.M} sits at ${c.leader.rk} with ${c.leader.pts} points. ${c.M} sits on his ass.`,
  // ---- last place
  (c) => c.cellar && `${c.cellar.M} is ${c.cellar.rec}. At least ${c.M} isn't ${c.cellar.M}. That's the bar now. That's the whole bar.`,
  (c) => c.cellar && `${c.cellar.M} in last at ${c.cellar.rec}. Every week I hope we play him, because it's the only time ${c.M} looks competent.`,
  (c) => c.cellar && c.cellar.streak <= -3 && `${c.cellar.M} has lost ${-c.cellar.streak} straight. That man's roster should be in witness protection.`,
  (c) => c.cellar && c.losing && `We're ${c.rec}, ${c.cellar.M} is ${c.cellar.rec}. ${c.M} and ${c.cellar.M} should start a support group. Meetings in the basement.`,
  (c) => c.cellar && `If ${c.M} keeps this up we'll be fighting ${c.cellar.M} for the toilet bowl, and honestly ${c.cellar.M} might win that too.`,
  // ---- the busiest manager
  (c) => c.busiest && `${c.busiest.M} made ${c.busiest.moves} moves this week. Dude is speed-running the waiver wire. Still better than ${c.M} doing nothing useful.`,
  (c) => c.busiest && c.moves === 0 && `${c.busiest.M} made ${c.busiest.moves} moves, ${c.M} made zero. One guy's a maniac, the other's a houseplant.`,
  (c) => c.busiest && `${c.busiest.M} churns his roster like he's getting paid per transaction. ${plural(c.busiest.moves, "move")} this week. Seek help.`,
  // ---- position flavour
  (c) => c.role === "quarterback" && `I'm a quarterback. I'm supposed to be the leader. How do I lead when ${c.M} is calling the plays from his couch?`,
  (c) => c.role === "running back" && `I'm a running back. I run into large men for a living. Somehow ${c.M}'s lineup decisions hurt more.`,
  (c) => c.role === "receiver" && `I'm a receiver. I catch things. ${c.M} couldn't catch a clue if it was thrown underhand.`,
  (c) => c.role === "tight end" && `Tight end. Blocking, catching, doing everything. Kind of like carrying ${c.M}'s whole fantasy season.`,
  (c) => c.role === "kicker" && `I'm the kicker. Nobody talks to the kicker. Fine by me, because the only guy who'd talk to me is ${c.M}.`,
  (c) => c.def && `We're an entire NFL defense and ${c.M} still found a way to be the weakest unit on this team.`,
  (c) => c.def && `Eleven of us on the field. None of us can stop ${c.M} from making his next move.`,
  (c) => !c.def && `${c.nfl} pays me in real money. ${c.M} pays me in anxiety.`,
  (c) => !c.def && `On ${c.nfl} I have a coaching staff. On ${c.M}'s team I have a guy with a phone and no plan.`,
  (c) => `${c.last} is a ${c.role} for ${c.nfl} and a hostage of ${c.M}. Put that on my Wikipedia.`,
  // ---- league-wide
  (c) => `${c.teams} managers in this league, and somehow I got ${c.M}. I didn't lose a draft. I lost a lottery.`,
  (c) => c.winning && c.up && `We're ${c.rec} and ${c.M} acts like he's in first. Bro. ${c.up.M} is literally right there above you.`,
  (c) => c.losing && c.down && `${c.down.M} is the only reason we're not lower, and that's an insult to ${c.down.M}.`,
];

// ------------------------------------------------------------------ shots at another team

export type ShotCtx = Ctx & {
  X: Rival;
  xAdds: string[];
  xDrops: string[];
  xChurn: string | null;
  xQb: string | null;
  xBench: string | null;
  xAhead: boolean;
  gap: number;
};

const SHOTS: ((c: ShotCtx) => unknown)[] = [
  (c) => `${c.X.M}? ${c.X.rec}. I've seen better management at a lemonade stand that got robbed.`,
  (c) => `${c.X.M} is ${c.X.rec} and ${c.X.rk}. I'd say more but my manager is ${c.M}, so I'm in no position. But still: ${c.X.M}, yikes.`,
  (c) => `${c.X.M} manages like he's afraid of the app. ${c.X.rec}. Touch the screen, coward.`,
  (c) => `Tell ${c.X.M} I said hi. Actually tell him I said "${c.X.rec}" and watch his face.`,
  (c) => `${c.X.M} has ${c.X.pts} points this season. I've seen more firepower in a water balloon.`,
  (c) =>
    c.gap === 0
      ? `${c.X.M} and ${c.M} have the same number of wins. Two clowns, one circus.`
      : `What's the difference between ${c.X.M} and ${c.M}? About ${plural(Math.abs(c.gap), "win")}. Still clowns.`,
  (c) => c.xAhead && `${c.X.M} is ${c.X.rec}, ahead of us. That's not on me, that's on ${c.M}. But fuck ${c.X.M} anyway, on principle.`,
  (c) => c.xAhead && `${c.X.M} sits ${c.X.rk}. Enjoy it. The view's nice until ${c.M} accidentally gets lucky against you.`,
  (c) => c.xAhead && `${c.X.M} is ahead of us and acts like he earned it. Nah. He just isn't ${c.M}. That's a low bar, man.`,
  (c) => !c.xAhead && `${c.X.M} is ${c.X.rec}, behind US. Behind ${c.M}! Do you understand how bad you have to be to be behind ${c.M}?`,
  (c) => !c.xAhead && `${c.X.M} is below us in the standings. Being worse than ${c.M} should come with a warning label.`,
  (c) => !c.xAhead && `I trash ${c.M} every day, but ${c.X.M}? ${c.X.rec}? That's a whole other level of lost.`,
  (c) => c.X.streak >= 2 && `${c.X.M} has won ${c.X.streak} straight and thinks he's figured it out. He hasn't. The schedule got soft and he got loud.`,
  (c) => c.X.streak >= 4 && `${c.X.streak}-game win streak for ${c.X.M}. Somebody check if he's been stepping on rakes for good luck. The bill is coming.`,
  (c) => c.X.streak <= -2 && `${c.X.M} has lost ${-c.X.streak} in a row. His lineup should come with a "do not resuscitate" order.`,
  (c) => c.X.streak <= -4 && `${-c.X.streak} straight losses for ${c.X.M}. Even ${c.M} pities him, and ${c.M} pities nobody.`,
  (c) => c.X.streak === 1 && `${c.X.M} won his last one and immediately got cocky. One win, ${c.X.M}. Relax.`,
  (c) => c.X.streak === -1 && `${c.X.M} lost his last one. I'd send condolences but I spent them all on ${c.M}.`,
  (c) => c.X.rank === 1 && `${c.X.M} is in first and still somebody's gotta knock him off. Might as well be the guys stuck with ${c.M}.`,
  (c) => c.X.rank === c.teams && `${c.X.M} in dead last at ${c.X.rec}. If I ever get traded there, just bury me in the end zone.`,
  (c) => c.X.rank === c.teams && `${c.X.M} is ${ordinal(c.teams)} of ${c.teams}. That's not a fantasy team, that's a support group with a logo.`,
  (c) => c.X.rank <= 3 && c.X.rank > 1 && `${c.X.M} at ${c.X.rk}, close enough to taste first, far enough to choke. I hope he chokes.`,
  (c) => c.xAdds[0] && `${c.X.M} picked up ${c.xAdds[0]}. Condolences to ${c.xAdds[0]}.`,
  (c) => c.xAdds.length >= 2 && `${c.X.M} added ${list(c.xAdds)} recently. He's not building a roster, he's panic-shopping at 2 a.m.`,
  (c) => c.xDrops[0] && `${c.X.M} cut ${c.xDrops[0]}. Smart move, ${c.xDrops[0]}. You're free now. Run.`,
  (c) => c.xDrops.length >= 2 && `${c.X.M} has dropped ${list(c.xDrops)}. His roster has the job security of a substitute teacher.`,
  (c) => c.xChurn && `${c.X.M} signed ${c.xChurn} and then cut him. That's not a waiver claim, that's a returned Amazon package.`,
  (c) => c.X.moves >= 3 && `${c.X.moves} moves this week for ${c.X.M}. He's refreshing the waiver wire like it's going to text him back.`,
  (c) => c.X.moves === 0 && `${c.X.M} made no moves this week. At ${c.X.rec}. Either he's confident or he forgot his password.`,
  (c) => c.xQb && `${c.X.M} is starting ${c.xQb} at quarterback. I'm sure he has his reasons. Bad ones. Dumb ones.`,
  (c) => c.xQb && `${c.xQb} has to take snaps for ${c.X.M}. Somebody start a GoFundMe for ${c.xQb}. Hazard pay.`,
  (c) => c.xBench && `${c.X.M} has ${c.xBench} sitting on his bench. I'd blame the player, but I've seen ${c.X.M}'s lineups.`,
  (c) => `${c.X.M} and ${c.M} should trade. Not players. Places. Just so everybody gets to suffer evenly.`,
  (c) => `If I had a dollar for every good decision ${c.X.M} made this season, I'd have ${c.X.wins} dollars and he'd still owe me.`,
  (c) => `${c.X.M}'s team has ${c.X.wins} wins. I've seen my manager ${c.M} get ${c.wins}. Neither of you should be proud.`,
  (c) => `${c.X.M} can talk all he wants. ${c.X.rec} talks louder.`,
  (c) => `${c.X.M} thinks he's a sleeper pick. He's not. He's just asleep.`,
  (c) => `Me? Talk shit about ${c.X.M}? I don't have to. His record does it for me: ${c.X.rec}.`,
  (c) => `${c.X.M} manages his team like he's trying to lose a bet. And at ${c.X.rec}, he's winning the bet.`,
];

function shotCtx(base: Ctx, data: WorldData, team: Team, target: Team): ShotCtx {
  const moves = movesOf(data.stories, target);
  const xAdds = uniq(moves.flatMap((m) => m.added));
  const xDrops = uniq(moves.flatMap((m) => m.dropped));
  const qb = target.players.find((p) => p.starter && p.pos === "QB");
  const bench = target.players.filter((p) => !p.starter && !isDefense(p) && p.pos !== "K");
  const benchPick = pickBy(bench, `${target.rosterId}:${team.rosterId}:bench`);
  return {
    ...base,
    X: rival(target),
    xAdds,
    xDrops,
    xChurn: xAdds.find((n) => xDrops.includes(n)) ?? null,
    xQb: qb ? qb.name : null,
    xBench: benchPick ? benchPick.name : null,
    xAhead: target.rank < team.rank,
    gap: target.wins - team.wins,
  };
}

// ------------------------------------------------------------------ public API

const render = <C>(tpls: ((c: C) => unknown)[], c: C) =>
  uniq(tpls.map((t) => t(c)).filter((s): s is string => typeof s === "string" && s.length > 0));

/** Teammates never open with the same line: walk the roster in order, each taking the next unused opener. */
function openerFor(data: WorldData, team: Team, p: Player): string {
  const used = new Set<string>();
  const base = hash(`opener:${team.rosterId}`);
  for (let i = 0; i < team.players.length; i++) {
    const mate = team.players[i];
    const opts = render(OPENERS, buildCtx(data, team, mate));
    let pick = opts[(base + i * 7) % opts.length];
    for (let k = 0; k < opts.length && used.has(pick); k++) pick = opts[(base + i * 7 + k + 1) % opts.length];
    if (mate.id === p.id) return pick;
    used.add(pick);
  }
  const opts = render(OPENERS, buildCtx(data, team, p));
  return opts[hash(p.id) % opts.length];
}

/** The nth thing this player says (n = 0 is his opener). Deterministic. */
export function playerLine(data: WorldData, team: Team, p: Player, n: number): string {
  const c = buildCtx(data, team, p);
  const seed = hash(`${p.id}:${team.rosterId}`);
  const opener = openerFor(data, team, p);
  if (n === 0) return opener;
  const rest = render([...BANK, ...OPENERS], c).filter((s) => s !== opener);
  const i = n - 1;
  const cycle = Math.floor(i / rest.length);
  return shuffled(rest, seed + cycle * 7919)[i % rest.length];
}

/** The nth shot this player takes at `target`. Deterministic. */
export function shotLine(data: WorldData, team: Team, p: Player, target: Team, n: number): string {
  const c = shotCtx(buildCtx(data, team, p), data, team, target);
  const lines = render(SHOTS, c);
  const seed = hash(`${p.id}:${team.rosterId}>${target.rosterId}`);
  const cycle = Math.floor(n / lines.length);
  return shuffled(lines, seed + cycle * 7919)[n % lines.length];
}

/** How many distinct lines exist for this player (for testing). */
export function bankSize(data: WorldData, team: Team, p: Player) {
  const c = buildCtx(data, team, p);
  return render([...BANK, ...OPENERS], c).length;
}

export const TEMPLATE_COUNT = OPENERS.length + BANK.length + SHOTS.length;
