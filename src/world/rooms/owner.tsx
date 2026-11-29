import { cast, gmLook } from "../Character";
import type { Mood, NpcSpec, RoomCtx, RoomDef, Team } from "../types";

/* ------------------------------------------------------------------ */
/* Every team is owned by the same kind of ancient oil billionaire.    */
/* Each roster gets its own name and obsession, picked by rosterId.    */
/* ------------------------------------------------------------------ */

type Owner = {
  name: string;
  short: string;
  /** His personal obsession, said out loud. */
  brag: string;
  /** What he bribes the Commissioner with. */
  bribe: string;
  /** Where he threatens to move the team. */
  dest: string;
};

const OWNERS: Owner[] = [
  { name: "Col. Buford T. Hollister III", short: "Colonel Hollister", brag: "I'd start a horse at quarterback. A horse has never once thrown an interception.", bribe: "a thoroughbred named Collusion", dest: "my horse ranch" },
  { name: "Judge Cornelius F. Pike", short: "Judge Pike", brag: "I bought a yacht just to store my other yachts. That's called vision, son.", bribe: "a yacht. A small one. Forty feet of shut-up", dest: "a yacht in international waters" },
  { name: "Thaddeus 'Big Crude' Wexler", short: "Mr. Wexler", brag: "I measure everything in barrels. How many barrels is a touchdown? Nobody will tell me!", bribe: "ten thousand barrels of sweet crude", dest: "an offshore oil platform" },
  { name: "Augustus P. Boondoggle Jr.", short: "Mr. Boondoggle", brag: "Every head on that wall I shot personally. The moose was unarmed. So was I. Fair fight.", bribe: "a stuffed bear wearing our jersey", dest: "my hunting lodge" },
  { name: "Rutherford H. Mossbanks", short: "Mr. Mossbanks", brag: "Paper money is for children. I only trust gold. And that safe. And nobody in this room.", bribe: "a gold bar, still warm", dest: "a vault under my vault" },
  { name: "Commodore Lyle Van Petroleum", short: "Commodore Lyle", brag: "I own a crater on the moon. Bought it from a man in a parking lot. Best deal I ever made.", bribe: "the deed to a moon crater", dest: "my crater on the moon" },
  { name: "Barnaby Q. Slickwater", short: "Mr. Slickwater", brag: "I fracked my own backyard. Found more backyard. That's how you build an empire.", bribe: "the mineral rights under his house", dest: "a hole I'm still digging" },
  { name: "Ezekiel Derrickson IV", short: "Mr. Derrickson", brag: "I own four bald eagles. Legally? Define legally. They do what I say.", bribe: "an eagle. Do not make eye contact with it", dest: "the eagle aviary" },
  { name: "Montgomery Gushman Sr.", short: "Mr. Gushman", brag: "There are forty-one statues of me in this state. Forty are on my land. One is on yours.", bribe: "a bust of me for his desk", dest: "the plaza with my statue" },
  { name: "Percival Crudington", short: "Mr. Crudington", brag: "My ostrich, Senator, has better instincts than any GM alive. He'd never start a kicker.", bribe: "breakfast with Senator. He bites", dest: "Senator's ostrich farm" },
  { name: "Hollis 'Pumpjack' Blackwell", short: "Mr. Blackwell", brag: "I'm a hundred and four. I intend to live forever, purely out of spite.", bribe: "a spot in my cryogenic freezer, bottom shelf", dest: "a bunker under a bunker" },
  { name: "Wendell 'The Spigot' McAllister", short: "Mr. McAllister", brag: "I bought the internet once. They mailed me a CD. I still have it. It's mine.", bribe: "a briefcase. What's in it? Yes", dest: "a barge I won in a card game" },
];

const ownerOf = (t: Team) => OWNERS[(t.rosterId - 1 + OWNERS.length) % OWNERS.length];

const ord = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const pts = (t: Team) => t.points.toFixed(1);
const pl = (k: number, word: string) => `${k} ${word}${k === 1 ? "" : "s"}`;

type Tier = "low" | "mid" | "high";

/** Everything the room says is derived here, once, from the real data. */
function facts({ data, team }: RoomCtx) {
  const O = ownerOf(team);
  const mgr = team.manager;
  const a = team.approval;
  const tier: Tier = a < 25 ? "low" : a <= 60 ? "mid" : "high";
  const verdict = a < 25 ? "fired" : a <= 60 ? "warning" : a <= 80 ? "extension" : "adopted";
  const n = data.teams.length;
  const w = team.wins;
  const l = team.losses;
  const rec = `${w}-${l}`;
  const s = team.streak;
  const ranked = [...data.teams].sort((x, y) => x.rank - y.rank);
  const leader = ranked[0];
  const bottom = ranked[ranked.length - 1];
  const others = ranked.filter((t) => t.rosterId !== team.rosterId);
  const rival =
    team.rank === 1
      ? ranked.find((t) => t.rank === 2) ?? others[0]
      : ranked.find((t) => t.rank === team.rank - 1) ?? others[0];
  const mine = data.stories.filter((st) => st.rosterId === team.rosterId);
  const added = [...new Set(mine.flatMap((st) => st.added))];
  const dropped = [...new Set(mine.flatMap((st) => st.dropped))];
  const addStory = mine.find((st) => st.added.length);
  const dropStory = mine.find((st) => st.dropped.length);
  const starter = team.players.find((p) => p.starter && p.pos !== "DEF" && p.pos !== "K");
  const candidates = [
    ...others.slice(0, 3).map((t) => `${t.manager} (${t.wins}-${t.losses})`),
    ...(bottom && bottom.rosterId !== team.rosterId ? [`${bottom.manager}?? (${bottom.wins}-${bottom.losses})`] : []),
    "The horse in the painting",
  ];
  return { O, mgr, a, tier, verdict, n, w, l, rec, s, leader, bottom, rival, mine, added, dropped, addStory, dropStory, starter, candidates };
}

const GM_MOOD: Record<Tier, Mood> = { low: "panic", mid: "sad", high: "happy" };
const OWNER_MOOD: Record<Tier, Mood> = { low: "angry", mid: "neutral", high: "happy" };

/* ------------------------------------------------------------------ */
/* The performance review                                              */
/* ------------------------------------------------------------------ */

function review(ctx: RoomCtx): { who: string; text: string }[] {
  const { team, data } = ctx;
  const f = facts(ctx);
  const { O, mgr, a, tier, verdict, n, w, l, rec, s, leader, rival, added, dropped, addStory } = f;
  const out: { who: string; text: string }[] = [];
  const say = (who: string, text: string) => out.push({ who, text });

  say("assistant", `${O.short}, sir, ${mgr} is here for the quarterly performance review. It's week ${data.week}.`);

  // Greeting
  if (tier === "low") say("owner", `${mgr}. Don't sit. That chair is worth more than your entire football opinion.`);
  else if (tier === "mid") say("owner", `Who is this? ...Oh. The football one. ${mgr}. I was told you'd be taller.`);
  else say("owner", `${mgr}! My boy! Come here! Somebody bring this genius a pony and a cigar!`);
  say("owner", O.brag);

  // Record: wrong, then corrected
  if (tier === "low") {
    say("owner", `Zero and ${w + l}, they tell me. ZERO WINS, ${mgr}! I've had ex-wives with better records!`);
    say("lawyer", `Correction, sir: ${rec}. He has ${w} wins. That's... also bad. ${ord(team.rank)} of ${n}.`);
  } else if (tier === "mid") {
    say("owner", `We're ${l}-${w}, Doug says. Which number is the winning one? The big one or the left one?`);
    say("lawyer", `The record is ${rec}, sir. ${w} wins, ${l} losses. ${ord(team.rank)} of ${n} in Little Jerusalem.`);
  } else {
    say("owner", `${w + l} and OH! Undefeated! Like me in federal court!`);
    say("lawyer", `${rec}, sir. There were ${l} losses. But ${ord(team.rank)} of ${n}, which is legitimately excellent.`);
  }

  // Streak: wrong guess, corrected, consequence
  if (s < 0) {
    const g = -s > 2 ? -s - 2 : -s + 2;
    say("owner", `And we've lost, what, ${g} in a row? I can feel it in my liver.`);
    say("assistant", `${-s} in a row, sir. ${-s} straight loss${-s === 1 ? "" : "es"}. Please don't throw the phone again.`);
    if (s <= -4) say("owner", `${-s} STRAIGHT?! Pack it up. We are relocating this franchise to ${O.dest}. Tonight.`);
    else say("owner", `Two more and this team moves to ${O.dest}. I've moved a team before. A bowling team. Nobody ever found it.`);
  } else if (s > 0) {
    say("owner", `And we've won ${s + 3} straight! I counted them myself, on my fingers, and on Doug's.`);
    say("assistant", `${s} straight, sir. ${pl(s, "win")} in a row. You counted my fingers twice.`);
    if (s >= 8) say("owner", `${s} straight! I want a statue of ${mgr}. Ninety feet. Solid gold. Saluting my statue.`);
    else if (s >= 3) say("owner", `${s} in a row! Throw a parade! Close the schools! Can I close the schools? Find out.`);
    else say("owner", `${pl(s, "win")} in a row. My granddaddy won ${s} in a row once. Then he struck oil and stopped caring.`);
  } else {
    say("owner", `What's our streak? Are we streaking? I streaked once. 1961. They named a highway after it.`);
    say("assistant", `No active streak, sir. We just... alternate. Like a sprinkler.`);
  }

  // GM's defence
  if (tier === "low") say("gm", `Sir, with respect, my projections had us at least—`);
  else if (tier === "mid") say("gm", `Sir, ${ord(team.rank)} isn't that bad if you squint, and the schedule—`);
  else say("gm", `Thank you, sir. Honestly it's a team effort. Mostly me, but a team effort.`);
  if (tier === "low") say("owner", `PROJECTIONS?! I'll project you off this balcony! I don't have a balcony! I'll BUILD one!`);

  // Points: owner thinks they're money
  say("owner", `And we've made, what, ${Math.round(team.points).toLocaleString("en-US")} million dollars? Put it in the safe.`);
  if (team.rank === 1) say("lawyer", `${pts(team)} fantasy points, sir. They are not money. They are, however, ${ord(team.rank)} in the league.`);
  else say("lawyer", `${pts(team)} fantasy points, sir. Not dollars. ${leader.name} have ${pts(leader)}, and they lead the league.`);

  // Waiver moves
  if (added.length) {
    say("owner", `Who in God's name is ${added[0]}? Did I pay for him? Is he a horse?`);
    say("assistant", `A pickup, sir. ${mgr} added him ${addStory?.when ?? "recently"}. ${pl(team.moves, "roster move")} in the last 7 days.`);
    if (dropped.length) say("owner", `And he CUT ${dropped[0]}? I had that man's name engraved on a shotgun!`);
    else if (added.length > 1) say("owner", `And ${added[1]} too?! Who are these people? Is this a football team or a bus station?`);
    else say("owner", `Well I don't like him. I've never seen him. That's the same thing.`);
  } else {
    say("owner", `Has this man signed anybody? I gave him a checkbook the size of a door!`);
    say("assistant", team.moves ? `${pl(team.moves, "roster move")} in 7 days, sir, but no new names. Paperwork only.` : `Zero roster moves in 7 days, sir. He's been... resting.`);
  }

  // The Commissioner drops by
  say("commish", `${O.short}! Just passing through. The league office has a little suggestion box. It accepts cash.`);
  say("owner", `Give the man ${O.bribe}. Now change our record to something with dignity.`);
  say("commish", `Can't touch ${rec}, sir. It's on Sleeper. But I accept the gift as a token of absolutely nothing.`);

  // Rival lackey
  if (rival) {
    const R = ownerOf(rival);
    const above = rival.rank < team.rank;
    say("lackey", `${R.short} of ${rival.name} sends his regards. ${rival.wins}-${rival.losses}, ${ord(rival.rank)}. ${above ? "He says enjoy the view from below." : "He says he's coming for you."}`);
    if (tier === "low") say("owner", `Tell ${R.short} I'll buy his team and turn it into a parking lot. Then a worse parking lot.`);
    else say("owner", `Tell ${R.short} my GM would beat his GM in a duel. Pistols. Dawn. Today if possible.`);
  }

  // Approval + verdict
  const vs = tier === "low" ? "That is below the horse." : tier === "mid" ? "Slightly above the moose." : "Higher than his own children, sir.";
  say("lawyer", `For the record: owner approval of ${mgr} stands at ${a}%. ${vs}`);

  if (verdict === "fired") {
    say("owner", `${mgr}, you're FIRED. Get out of my building. Take the elevator. Not that one. That one's mine.`);
    say("gm", `Can I at least keep the lanyard?`);
    say("janitor", `Office measured. Desk goes out Tuesday. The plant stays. The plant did nothing wrong.`);
  } else if (verdict === "warning") {
    say("owner", `Final warning, ${mgr}. Win, or I replace you with ${f.candidates[0].replace(/ \(.*$/, "")}. Or the horse.`);
    say("gm", `Understood, sir. ...Which horse?`);
    say("janitor", `I'm measuring your office anyway. Just in case. Professional habit. Nothing personal.`);
  } else if (verdict === "extension") {
    say("owner", `Doug! Extend ${mgr}'s contract. Ten years. Paid in gold bars and land.`);
    say("gm", `Thank you, sir! What land?`);
    say("owner", `Don't ask about the land.`);
    say("janitor", `Putting your name on a bigger door, chief. Brass. Real brass.`);
  } else {
    say("owner", `${mgr}, I'm adopting you. Legally. As my son and sole heir. You get the moose.`);
    say("gm", `I... thank you, sir? Do I have to call you Dad?`);
    say("lawyer", `The adoption papers are drafted. My hourly rate also applies to sons.`);
    say("janitor", `Measuring the old heir's office for you. He's taking it badly.`);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Cast                                                                */
/* ------------------------------------------------------------------ */

function cast_(ctx: RoomCtx): NpcSpec[] {
  const { team } = ctx;
  const f = facts(ctx);
  const { O, mgr, a, tier, verdict, n, rec, s, leader, bottom, rival, added, dropped, dropStory, starter, mine } = f;
  const R = rival ? ownerOf(rival) : O;

  const ownerLines: string[] = [
    O.brag,
    tier === "low"
      ? `${a}% approval. You know what else is ${a}%? Nothing I own. Everything I own is a hundred.`
      : tier === "mid"
        ? `I don't understand the football. I understand ${ord(team.rank)} out of ${n}, and I don't like it.`
        : `${a}% approval! That's higher than my approval of my own heart surgeon!`,
    s <= -4
      ? `${-s} straight losses. The moving trucks are idling. We go to ${O.dest} at dawn.`
      : s >= 8
        ? `${s} straight wins! Where's my statue of ${mgr}? I said GOLD. That's bronze! Is that bronze?!`
        : s >= 3
          ? `${s} in a row! I'd like to buy the city a parade. And then the city.`
          : `${rec}. In my day we didn't have records. We had duels.`,
    added[0] ? `Who in God's name is ${added[0]}? Somebody find him and have him stuffed.` : `Nobody's signed anybody? I want transactions! I want paperwork! I want to hear a fax machine!`,
    starter ? `Is ${starter.name} on our team? I've never heard of him. Fire him. No, promote him. Which one costs more?` : `Who even plays for us? Doug, get me a list. On gold paper.`,
    leader.rosterId === team.rosterId
      ? `First place. Of course. I bought first place in 1974 and I never gave it back.`
      : `${leader.name} are in first? Buy them. Buy them and fire everyone. Including the building.`,
    `Doug, why is the Commissioner always in my office? ...Oh, I'm paying him. Carry on.`,
  ];

  const gmLines: string[] = [
    tier === "low"
      ? `${rec}. ${ord(team.rank)} of ${n}. I've been summoned up here and nobody summoned up here comes back down.`
      : tier === "mid"
        ? `${rec}. It's fine. It's fine. He keeps calling me "the football one."`
        : `${rec}, ${ord(team.rank)} place. He keeps trying to give me a horse. I live in an apartment.`,
    `Owner approval: ${a}%. The gauge is on the wall. ${a < 40 ? "He installed it to watch it go down." : "He polishes it every morning."}`,
    dropped[0]
      ? `I dropped ${dropped[0]} ${dropStory?.when ?? "recently"} and he's acting like I sold his grandmother.`
      : `I didn't make a single move and he's mad about that too.`,
    s < 0 ? `${-s} straight losses. There are moving trucks outside. Where are they moving me?` : s > 0 ? `${s} straight wins and he still calls me Doug. Doug is the assistant.` : `No streak. He thinks "streak" means something from 1961.`,
    `I tried explaining fantasy points. He tried to deposit them.`,
    verdict === "fired" ? `The janitor is measuring my office. I'm still in it.` : verdict === "adopted" ? `He's adopting me. I didn't ask. Nobody asks him anything.` : `If I see the janitor with a tape measure, I'm running.`,
  ];

  const assistantLines: string[] = [
    `Sir's mood today: ${tier === "low" ? "incandescent" : tier === "mid" ? "suspicious of the furniture" : "terrifyingly fond"}. Approval reading: ${a}%.`,
    `I correct him and he throws the phone. The phone is gold. It really, really hurts.`,
    `Real numbers: ${rec}, ${ord(team.rank)} of ${n}, ${pts(team)} points. He'll hear none of it.`,
    `${pl(team.moves, "roster move")} in the last 7 days. ${team.moves >= 4 ? "He's started calling the GM 'the revolving door.'" : team.moves === 0 ? "He thinks that means the GM is dead." : "He wants each one explained using horses."}`,
    `He calls me Doug. My name is Doug. That's the one thing he gets right.`,
    `If you hear the word "relocation", get in the elevator. Don't wait for me.`,
  ];

  const lawyerLines: string[] = [
    `Barry Kluge, Esq. I bill in 6-minute increments and I correct the Owner in 6-second ones.`,
    `Certified figures: ${rec}. ${pts(team)} points. ${ord(team.rank)} of ${n}. Approval ${a}%.`,
    leader.rosterId === team.rosterId
      ? `We lead the league. Second is ${rival?.name ?? "nobody"} at ${rival ? `${rival.wins}-${rival.losses}` : "?"}. Sir has already sued them preemptively.`
      : `${leader.name} lead at ${leader.wins}-${leader.losses}, ${pts(leader)} points. Sir wants to know if that's legal.`,
    bottom.rosterId === team.rosterId
      ? `We are last. Dead last. I've drafted the relocation paperwork in pencil. Pencil, for now.`
      : `${bottom.name} are last at ${bottom.wins}-${bottom.losses}. Sir finds that comforting.`,
    `Fantasy points are not legal tender. I have explained this to him eleven times. Under oath.`,
    mine.length ? `Latest filing: "${mine[0].headline}." Sir wants it overturned.` : `No transactions on file for this franchise lately. Sir finds that suspicious.`,
  ];

  const commishLines: string[] = [
    `Love this office. Love the safe. Love what's in the safe.`,
    `${leader.name} lead the league at ${leader.wins}-${leader.losses}. I'd be happy to look into that. For a fee.`,
    `I can't change the standings. I can, however, accept a horse.`,
    `${O.short} has bribed me ${tier === "high" ? "out of pure joy" : "out of pure rage"} three times this week. I'm not complaining.`,
    `Every owner in this league is exactly like him. I've seen the inside of twelve safes.`,
  ];

  const lackeyLines: string[] = rival
    ? [
        `I work for ${R.short}, owner of ${rival.name}. He sent me to gloat. I'm gloating.`,
        `${rival.name}: ${rival.wins}-${rival.losses}, ${ord(rival.rank)}. You: ${rec}, ${ord(team.rank)}. I'll show myself out. Eventually.`,
        `${R.short} says your owner is "a senile oil puddle." His words. I'm just the mouth.`,
        rival.streak >= 2 ? `We've won ${rival.streak} straight. My boss had me deliver a cake about it.` : rival.streak <= -2 ? `We've lost ${-rival.streak} straight. I was told not to mention that. I mentioned it.` : `My boss wants to buy your stadium and turn it into a stable.`,
        `I'm also measuring the office. For my boss. In case this goes how I think.`,
      ]
    : [`I'm a lackey. I'm not sure whose.`, `I'll wait here.`, `Nice moose.`, `I'm just here for the cash.`, `Is that safe always open?`];

  const janitorLines: string[] = [
    verdict === "fired" || verdict === "warning"
      ? `Measuring ${mgr}'s office for the next guy. Eleven by fourteen. Smaller if approval hits ${Math.max(1, a - 10)}.`
      : `Measuring ${mgr}'s office for a trophy case. Weird feeling. Haven't done this in years.`,
    `Third GM office I've measured this season. Every owner in this league is the same guy in a different hat.`,
    s <= -4 ? `If we relocate, I'm not packing that moose. The moose stays.` : `I polish the armor every Tuesday. There's still a guy in there. Nobody believes me.`,
    `The safe's always open. He likes it to breathe.`,
    `${team.name}. ${rec}. I've got a nameplate for every outcome.`,
  ];

  const guardLines: string[] = [
    `Name's Tiny. ${O.short} says if approval goes under 25, I carry the GM out. It's ${a}.`,
    a < 25 ? `I already stretched. Nothing personal, ${mgr}.` : `I'm not carrying anyone today. Probably.`,
    `Nobody touches the safe. Nobody touches the horse painting. Nobody touches the Owner. He's fragile. Like, physically.`,
    `I was hired for security. Mostly I carry him up the stairs when the gold elevator's stuck.`,
    `The suit of armor is my backup. He's never helped once.`,
  ];

  return [
    { id: "janitor", name: "Earl", role: "Facilities", look: cast("janitor"), x: 205, scale: 0.95, behavior: "wander", range: 60, speed: 35, mood: verdict === "fired" ? "smug" : "neutral", voice: "janitor", lines: janitorLines },
    { id: "lackey", name: rival ? `Chet (${R.short}'s guy)` : "Chet", role: "Rival lackey", look: cast("rick"), x: 320, scale: 0.92, behavior: "wander", range: 50, speed: 45, mood: "smug", voice: "rick", lines: lackeyLines },
    { id: "gm", name: mgr, role: "GM", look: gmLook(team), x: 445, behavior: "pace", range: 32, speed: tier === "low" ? 85 : 40, mood: GM_MOOD[tier], voice: "gm", lines: gmLines },
    { id: "owner", name: O.name, role: "Owner", look: cast("owner"), x: 615, scale: 0.8, behavior: "pace", range: 55, speed: tier === "low" ? 60 : 28, mood: OWNER_MOOD[tier], voice: "owner", lines: ownerLines },
    { id: "assistant", name: "Doug", role: "Assistant", look: cast("kevin"), x: 765, scale: 0.9, behavior: "wander", range: 40, speed: 90, mood: "panic", facing: -1, voice: "kevin", lines: assistantLines },
    { id: "lawyer", name: "Barry Kluge, Esq.", role: "Counsel", look: cast("reporter"), x: 885, scale: 0.97, behavior: "idle", facing: -1, mood: "neutral", voice: "reporter", lines: lawyerLines },
    { id: "commish", name: "The Commissioner", role: "Commissioner", look: cast("commish"), x: 1005, behavior: "wander", range: 70, speed: 40, facing: -1, mood: "smug", voice: "commish", lines: commishLines },
    { id: "guard", name: "Tiny", role: "Security", look: cast("bartender"), x: 1130, scale: 1.02, behavior: "idle", facing: -1, mood: a < 25 ? "angry" : "neutral", voice: "bartender", lines: guardLines },
  ];
}

/* ------------------------------------------------------------------ */
/* Overlays                                                            */
/* ------------------------------------------------------------------ */

const SIGN = { fontFamily: "var(--font-bebas), Impact, sans-serif" } as const;
const INK = "#0f172a";

function Gauge({ a }: { a: number }) {
  // Brass dial hung over the antler wall.
  const cx = 275;
  const cy = 118;
  const r = 48;
  const ang = Math.PI * (1 - a / 100); // 180deg (left) .. 0deg (right)
  const nx = cx + Math.cos(ang) * (r - 8);
  const ny = cy - Math.sin(ang) * (r - 8);
  const arc = (from: number, to: number) => {
    const p = (v: number) => {
      const t = Math.PI * (1 - v / 100);
      return `${cx + Math.cos(t) * r} ${cy - Math.sin(t) * r}`;
    };
    return `M ${p(from)} A ${r} ${r} 0 0 1 ${p(to)}`;
  };
  const col = a < 25 ? "#dc2626" : a <= 60 ? "#f59e0b" : "#16a34a";
  return (
    <g>
      <line x1={cx} y1={36} x2={cx - 30} y2={12} stroke="#78350f" strokeWidth={2} />
      <line x1={cx} y1={36} x2={cx + 30} y2={12} stroke="#78350f" strokeWidth={2} />
      <rect x={cx - 66} y={40} width={132} height={118} rx={12} fill="#b8860b" stroke={INK} strokeWidth={3.5} />
      <rect x={cx - 59} y={47} width={118} height={104} rx={8} fill="#fdf6e3" stroke={INK} strokeWidth={2} />
      <text x={cx} y={64} textAnchor="middle" fontSize={15} fill={INK} style={SIGN} letterSpacing={1}>OWNER APPROVAL</text>
      <path d={arc(0, 25)} stroke="#dc2626" strokeWidth={11} fill="none" />
      <path d={arc(25, 60)} stroke="#f59e0b" strokeWidth={11} fill="none" />
      <path d={arc(60, 100)} stroke="#16a34a" strokeWidth={11} fill="none" />
      <path d={arc(0, 100)} stroke={INK} strokeWidth={2} fill="none" opacity={0.4} />
      <g>
        <line x1={cx} y1={cy} x2={nx} y2={ny} stroke={INK} strokeWidth={4} strokeLinecap="round" />
        <animateTransform attributeName="transform" type="rotate" values={`-3 ${cx} ${cy}; 3 ${cx} ${cy}; -3 ${cx} ${cy}`} dur={a < 25 ? "0.25s" : "1.2s"} repeatCount="indefinite" />
      </g>
      <circle cx={cx} cy={cy} r={6} fill={INK} />
      <text x={cx} y={cy + 28} textAnchor="middle" fontSize={26} fill={col} stroke={INK} strokeWidth={0.8} style={SIGN}>{a}%</text>
    </g>
  );
}

function Portrait({ team, a }: { team: Team; a: number }) {
  const cx = 847;
  const cy = 104;
  const face = team.avatar ? team.avatar.replace("/thumbs/", "/") : null;
  return (
    <g>
      <defs>
        <clipPath id="owner-portrait-clip">
          <ellipse cx={cx} cy={cy} rx={30} ry={36} />
        </clipPath>
      </defs>
      <ellipse cx={cx} cy={cy} rx={38} ry={42} fill="#d4a017" stroke={INK} strokeWidth={3.5} />
      <ellipse cx={cx} cy={cy} rx={33} ry={37} fill="#92400e" stroke={INK} strokeWidth={1.5} />
      <ellipse cx={cx} cy={cy} rx={30} ry={36} fill="#e2e8f0" />
      {face ? (
        <image href={face} x={cx - 36} y={cy - 36} width={72} height={72} preserveAspectRatio="xMidYMid slice" clipPath="url(#owner-portrait-clip)" />
      ) : (
        <text x={cx} y={cy + 12} textAnchor="middle" fontSize={34} fill="#64748b" style={SIGN}>?</text>
      )}
      <ellipse cx={cx} cy={cy} rx={30} ry={36} fill="none" stroke={INK} strokeWidth={2} />
      {a < 25 ? (
        <g>
          {/* dartboard taped over the GM */}
          <circle cx={cx} cy={cy} r={28} fill="none" stroke="#dc2626" strokeWidth={5} opacity={0.85} />
          <circle cx={cx} cy={cy} r={18} fill="none" stroke="#16a34a" strokeWidth={4} opacity={0.85} />
          <circle cx={cx} cy={cy} r={7} fill="#dc2626" opacity={0.85} stroke={INK} strokeWidth={1} />
          {[
            [cx - 10, cy - 14, -30],
            [cx + 12, cy + 4, 20],
            [cx + 2, cy + 18, -5],
          ].map(([x, y, rot], i) => (
            <g key={i} transform={`rotate(${rot} ${x} ${y})`}>
              <line x1={x} y1={y} x2={x - 18} y2={y - 6} stroke={INK} strokeWidth={2.5} />
              <path d={`M ${x - 18} ${y - 6} l -7 -6 l 2 8 z`} fill="#dc2626" stroke={INK} strokeWidth={1} />
            </g>
          ))}
        </g>
      ) : a <= 60 ? (
        <g transform={`rotate(-8 ${cx + 22} ${cy + 26})`}>
          <rect x={cx + 2} y={cy + 12} width={46} height={30} fill="#fde047" stroke={INK} strokeWidth={1.5} />
          <text x={cx + 25} y={cy + 25} textAnchor="middle" fontSize={10} fill={INK} style={SIGN}>UNDER</text>
          <text x={cx + 25} y={cy + 37} textAnchor="middle" fontSize={10} fill={INK} style={SIGN}>REVIEW</text>
        </g>
      ) : (
        <g className="bob">
          <ellipse cx={cx} cy={cy - 48} rx={24} ry={6} fill="none" stroke="#fde047" strokeWidth={6} opacity={0.5} />
          <ellipse cx={cx} cy={cy - 48} rx={24} ry={6} fill="none" stroke="#facc15" strokeWidth={3.5} />
        </g>
      )}
    </g>
  );
}

function DeskPaper({ f }: { f: ReturnType<typeof facts> }) {
  const x = 735;
  const y = 186;
  const w = 102;
  const h = 102;
  const title = f.verdict === "adopted" ? "ADOPTION PAPERS" : f.verdict === "extension" ? "CONTRACT EXT." : "GM CANDIDATES";
  const rows =
    f.verdict === "adopted"
      ? [`Heir: ${f.mgr}`, "Gets: the moose", "Gets: 3 oil wells", "Gets: Doug"]
      : f.verdict === "extension"
        ? [`For: ${f.mgr}`, "Term: 10 years", "Pay: gold bars", "Land: don't ask"]
        : f.candidates.slice(0, f.verdict === "fired" ? 4 : 5);
  return (
    <g transform={`rotate(-3 ${x + w / 2} ${y + h})`}>
      <line x1={x + 18} y1={y + h} x2={x + 30} y2={y + 30} stroke="#78350f" strokeWidth={3} />
      <rect x={x} y={y} width={w} height={h} fill="#fefce8" stroke={INK} strokeWidth={2.5} />
      <text x={x + w / 2} y={y + 16} textAnchor="middle" fontSize={14} fill="#991b1b" style={SIGN}>{title}</text>
      <line x1={x + 6} y1={y + 21} x2={x + w - 6} y2={y + 21} stroke="#991b1b" strokeWidth={1} />
      {rows.map((r, i) => (
        <text key={i} x={x + 6} y={y + 34 + i * 13} fontSize={8.5} fontWeight={700} fill={INK}>
          {(r.length > 22 ? r.slice(0, 21) + "…" : r)}
        </text>
      ))}
      {f.verdict === "fired" && (
        <text x={x + w / 2} y={y + h - 4} textAnchor="middle" fontSize={13} fill="#dc2626" style={SIGN} transform={`rotate(-12 ${x + w / 2} ${y + h - 8})`}>
          HIRING NOW
        </text>
      )}
    </g>
  );
}

function StadiumModel({ team, f }: { team: Team; f: ReturnType<typeof facts> }) {
  const cx = 1200;
  const top = 318;
  return (
    <g>
      {/* pedestal */}
      <rect x={cx - 30} y={top + 12} width={60} height={74} fill="#7f1d1d" stroke={INK} strokeWidth={3} />
      <rect x={cx - 36} y={top + 4} width={72} height={12} fill="#d4a017" stroke={INK} strokeWidth={2.5} />
      <rect x={cx - 36} y={top + 82} width={72} height={8} fill="#d4a017" stroke={INK} strokeWidth={2.5} />
      <text x={cx} y={top + 44} textAnchor="middle" fontSize={11} fill="#fde68a" style={SIGN}>
        {team.effects.fire ? "DO NOT" : "SCALE"}
      </text>
      <text x={cx} y={top + 56} textAnchor="middle" fontSize={11} fill="#fde68a" style={SIGN}>
        {team.effects.fire ? "EXTINGUISH" : "MODEL"}
      </text>
      {team.effects.fire && (
        <text x={cx} y={top + 68} textAnchor="middle" fontSize={8} fill="#fde68a" style={SIGN}>(INSURANCE)</text>
      )}
      {/* bowl */}
      <ellipse cx={cx} cy={top} rx={34} ry={12} fill="#94a3b8" stroke={INK} strokeWidth={2.5} />
      <ellipse cx={cx} cy={top - 4} rx={26} ry={7} fill="#16a34a" stroke={INK} strokeWidth={1.5} />
      <rect x={cx - 34} y={top - 6} width={68} height={6} fill="#94a3b8" />
      <path d={`M ${cx - 34} ${top - 6} Q ${cx} ${top - 22} ${cx + 34} ${top - 6}`} fill="none" stroke={INK} strokeWidth={2.5} />
      {f.s >= 8 && (
        <g>
          <rect x={cx - 3} y={top - 30} width={6} height={22} fill="#facc15" stroke={INK} strokeWidth={1.2} />
          <circle cx={cx} cy={top - 34} r={5} fill="#facc15" stroke={INK} strokeWidth={1.2} />
        </g>
      )}
      {team.effects.fire && (
        <g>
          <path className="flame" d={`M ${cx - 30} ${top - 2} q 8 -40 18 -22 q 4 -28 16 -38 q 4 26 14 18 q 10 10 12 42 z`} fill="#f97316" stroke={INK} strokeWidth={2} />
          <path className="flame" d={`M ${cx - 18} ${top - 4} q 6 -22 12 -12 q 4 -18 10 -22 q 4 16 10 12 q 4 10 4 22 z`} fill="#fde047" style={{ animationDelay: "-0.2s" }} />
          <circle className="smoke" cx={cx - 6} cy={top - 50} r={12} fill="#334155" />
          <circle className="smoke" cx={cx + 10} cy={top - 56} r={10} fill="#475569" style={{ animationDelay: "-1.4s" }} />
        </g>
      )}
      {team.effects.trucks && !team.effects.fire && (
        <g transform={`rotate(8 ${cx} ${top - 40})`}>
          <rect x={cx - 30} y={top - 50} width={60} height={18} fill="#fef08a" stroke={INK} strokeWidth={2} />
          <text x={cx} y={top - 37} textAnchor="middle" fontSize={12} fill="#991b1b" style={SIGN}>RELOCATING</text>
        </g>
      )}
    </g>
  );
}

function Nameplate({ O }: { O: Owner }) {
  const x = 740;
  const y = 330;
  return (
    <g>
      <rect x={x} y={y} width={92} height={22} rx={3} fill="#1c1917" stroke="#d4a017" strokeWidth={2} />
      <text x={x + 46} y={y + 16} textAnchor="middle" fontSize={Math.min(13, 150 / O.short.length)} fill="#fde68a" style={SIGN}>
        {O.short.toUpperCase()}
      </text>
    </g>
  );
}

function Background(ctx: RoomCtx) {
  const f = facts(ctx);
  return (
    <>
      <image href="/art/owner.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />
      {/* elevator floor indicator */}
      <rect x={42} y={80} width={30} height={14} rx={2} fill="#0f172a" />
      <text className="blink" x={57} y={91} textAnchor="middle" fontSize={11} fill="#f87171" style={SIGN}>PH</text>
      <Gauge a={ctx.team.approval} />
      <Portrait team={ctx.team} a={ctx.team.approval} />
      <DeskPaper f={f} />
      <Nameplate O={f.O} />
      <StadiumModel team={ctx.team} f={f} />
    </>
  );
}

const room: RoomDef = {
  id: "owner",
  name: "Owner's Suite",
  width: 1260,
  floorY: 486,
  spawnX: 160,
  doors: [{ x: 70, to: "hub", label: "Main Street" }],
  blurb: (ctx) => {
    const f = facts(ctx);
    const v = { fired: "is about to fire", warning: "is giving a final warning to", extension: "wants to extend", adopted: "is legally adopting" }[f.verdict];
    return `${f.O.name} (${f.a}% approval) ${v} ${f.mgr} after a ${f.rec} start.`;
  },
  npcs: cast_,
  script: review,
  Background,
};

export default room;
