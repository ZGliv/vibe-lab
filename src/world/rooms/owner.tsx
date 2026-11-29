import { cast, gmLook, playerLook } from "../Character";
import type { Beat, Mood, NpcSpec, Player, RoomCtx, RoomDef, Team } from "../types";

/* ------------------------------------------------------------------ */
/* Every team is owned by the same kind of ancient oil billionaire.    */
/* Each roster gets its own name and obsession, picked by rosterId,    */
/* and the obsession is what hijacks every performance review.         */
/* ------------------------------------------------------------------ */

type Owner = {
  name: string;
  short: string;
  /** The obsession, as a noun ("horse"). */
  thing: string;
  /** Opening line: the obsession before any football is discussed. */
  brag: string;
  /** The obsession judging a real roster decision. */
  obsess: (player: string, verb: string) => string;
  /** Who he has already lined up to replace a fired GM. */
  replace: string;
  /** Doug's calm objection to that replacement. */
  retort: string;
  /** Last line after the GM has been dragged out. */
  firedButton: string;
  /** The absurd third gift for a GM he loves. */
  gift: string;
  /** Last line after the GM faints. */
  faintButton: string;
  /** What he bribes the Commissioner with. */
  bribe: string;
};

const OWNERS: Owner[] = [
  {
    name: "Col. Buford T. Hollister III", short: "Colonel Hollister", thing: "horse",
    brag: "Has the horse eaten? Nobody discusses football until the horse has eaten.",
    obsess: (p, v) => `A horse would never have ${v} ${p}. A horse can smell a bad matchup.`,
    replace: "Thunderclap. He's a horse.", retort: "Sir, he can't hold a pen.",
    firedButton: "Bring Thunderclap up. Take the stairs. He's scared of elevators.",
    gift: "my second-favourite horse", faintButton: "Let him rest. Somebody saddle up his new brother.",
    bribe: "a racehorse named Collusion",
  },
  {
    name: "Judge Cornelius F. Pike", short: "Judge Pike", thing: "yacht",
    brag: "Doug, why doesn't this office float? I asked for an office that floats.",
    obsess: (p, v) => `You ${v} ${p}? I've thrown yacht captains overboard for less.`,
    replace: "Captain Ferris, my yacht captain.", retort: "Sir, Captain Ferris is lost at sea.",
    firedButton: "Radio Captain Ferris. Tell him he's got a team now. Tell him to row faster.",
    gift: "a yacht. It's in the lobby. It doesn't fit", faintButton: "Put him on the yacht. Sail him somewhere nice.",
    bribe: "a small yacht. Forty feet of shut-up",
  },
  {
    name: "Thaddeus 'Big Crude' Wexler", short: "Mr. Wexler", thing: "barrel",
    brag: "First question. How many barrels is a touchdown? NOBODY WILL TELL ME.",
    obsess: (p, v) => `You ${v} ${p}. How many barrels does he produce? Zero? Dry well, son.`,
    replace: "the oil well behind my house. It produces every single week.", retort: "Sir, a well can't set a lineup.",
    firedButton: "Go tell the oil well, Doug. It's going to be so proud.",
    gift: "a working oil well with your name on it", faintButton: "Pump the boy a barrel. He'll want a drink when he wakes.",
    bribe: "ten thousand barrels of sweet crude",
  },
  {
    name: "Augustus P. Boondoggle Jr.", short: "Mr. Boondoggle", thing: "moose",
    brag: "See that moose? He disappointed me once too.",
    obsess: (p, v) => `You ${v} ${p}? I've seen more fight in the moose. The moose is on a wall.`,
    replace: "The moose. He's never lost a game. He's never PLAYED one.", retort: "Sir, the moose is mounted on the wall.",
    firedButton: "Doug, clear a spot on the wall next to the moose. For his lanyard.",
    gift: "the moose. You've earned the moose", faintButton: "Get him a blanket. Not the bear one. The bear's using it.",
    bribe: "a stuffed bear in our jersey",
  },
  {
    name: "Rutherford H. Mossbanks", short: "Mr. Mossbanks", thing: "gold bar",
    brag: "Doug, did you count the gold? Count it again. It feels light.",
    obsess: (p, v) => `You ${v} ${p}. Is ${p} made of gold? No? Then why is he on my team?`,
    replace: "a gold bar. It has never once started a kicker.", retort: "Sir, that is just a gold bar.",
    firedButton: "Put the gold bar in his office. And lock it. The gold, not the office.",
    gift: "a gold bar for every win. Doug, bring the wheelbarrow", faintButton: "They always faint near the gold. Prop him against the safe.",
    bribe: "a gold bar, still warm",
  },
  {
    name: "Commodore Lyle Van Petroleum", short: "Commodore Lyle", thing: "moon crater",
    brag: "Has anyone from the moon called? My crater lease is up.",
    obsess: (p, v) => `You ${v} ${p}? On the moon he'd weigh nothing. He'd STILL be dead weight.`,
    replace: "the first GM on the moon. I'll find one up there.", retort: "Sir, there is nobody on the moon.",
    firedButton: "Call NASA. Ask what a one-way ticket costs. For him. I'm joking. Find out.",
    gift: "half my moon crater. The half with the rock", faintButton: "Let him sleep. He's dreaming of his crater.",
    bribe: "the deed to a moon crater",
  },
  {
    name: "Barnaby Q. Slickwater", short: "Mr. Slickwater", thing: "drill",
    brag: "Feel that? That's my backyard. I'm fracking it again.",
    obsess: (p, v) => `I'd frack this office before I ${v} ${p}. And I love this office.`,
    replace: "a drill. It digs every day. It never asks about waiver priority.", retort: "Sir, that's a drill.",
    firedButton: "Start the drill, Doug. Right where he was standing.",
    gift: "the mineral rights under this building", faintButton: "FRACK THE LOBBY IN HIS HONOUR!",
    bribe: "the mineral rights under his house",
  },
  {
    name: "Ezekiel Derrickson IV", short: "Mr. Derrickson", thing: "eagle",
    brag: "The eagles are restless today. Somebody's getting eaten. Let's begin.",
    obsess: (p, v) => `My eagle Liberty would never have ${v} ${p}. Liberty has the eyes of God.`,
    replace: "Liberty. She's an eagle. She hunts. You don't.", retort: "Sir, Liberty bit the last GM.",
    firedButton: "Release Liberty into the parking lot. Just to make sure he leaves.",
    gift: "an eagle. Do not make eye contact with it", faintButton: "Keep the eagles away from him. They think he's food.",
    bribe: "an eagle. Don't look at it",
  },
  {
    name: "Montgomery Gushman Sr.", short: "Mr. Gushman", thing: "statue",
    brag: "Before we start, face the statue of me. Not me. The statue.",
    obsess: (p, v) => `You ${v} ${p}? Is there a statue of ${p}? No. There are forty-one of me.`,
    replace: "a statue of me in a headset. It's already better at this.", retort: "Sir, the statue hasn't been cast yet.",
    firedButton: "Measure his office for the statue. Cut a hole in the ceiling.",
    gift: "a statue of you. Next to a much bigger statue of me", faintButton: "Get the sculptor. I want this moment in bronze.",
    bribe: "a bust of me for his desk",
  },
  {
    name: "Percival Crudington", short: "Mr. Crudington", thing: "ostrich",
    brag: "Senator the ostrich is listening. Choose your words. He bites.",
    obsess: (p, v) => `Senator would never have ${v} ${p}. Senator has instincts. Senator has a beak.`,
    replace: "Senator. He's an ostrich. He has a beak and a plan.", retort: "Sir, Senator ate the last lineup card.",
    firedButton: "Bring Senator up. Tell him he got the job. Don't explain what a job is.",
    gift: "breakfast with Senator, every day, forever", faintButton: "Senator does that too. Leave him, he'll come round.",
    bribe: "breakfast with Senator. He bites",
  },
  {
    name: "Hollis 'Pumpjack' Blackwell", short: "Mr. Blackwell", thing: "freezer",
    brag: "I'm a hundred and four. I will outlive you, this team, and this meeting.",
    obsess: (p, v) => `You ${v} ${p}? I've outlived nine doctors. I'll outlive that decision.`,
    replace: "me. I'll do it myself. I've got time. I've got ALL the time.", retort: "Sir, you're a hundred and four.",
    firedButton: "Doug. Freeze his parking spot. Literally. The freezer.",
    gift: "a spot in my cryogenic freezer, top shelf", faintButton: "Put him in the freezer for a nap. Set it to nap.",
    bribe: "a spot in my cryogenic freezer",
  },
  {
    name: "Wendell 'The Spigot' McAllister", short: "Mr. McAllister", thing: "camel",
    brag: "I bought something this morning, Doug. Find out what. It's big and it's breathing.",
    obsess: (p, v) => `You ${v} ${p}? Can I buy him? Buy him, Doug. Then sell him. Then buy him back.`,
    replace: "whatever I bought this morning. It's in the lobby.", retort: "Sir, it's a camel. You bought a camel.",
    firedButton: "Send the camel up. Give it his lanyard.",
    gift: "the internet. On CD. The original", faintButton: "Buy him a bed, Doug. Or a hospital. Whichever's closer.",
    bribe: "a briefcase. What's in it? Yes",
  },
];

const ownerOf = (t: Team) => OWNERS[(t.rosterId - 1 + OWNERS.length) % OWNERS.length];

type Tier = "low" | "mid" | "high";

/** Everything the scene needs, derived once from the real data. */
function facts({ data, team }: RoomCtx) {
  const O = ownerOf(team);
  const mgr = team.manager;
  const a = team.approval;
  const tier: Tier = a < 25 ? "low" : a <= 60 ? "mid" : "high";
  const verdict = a < 25 ? "fired" : a <= 60 ? "warning" : a <= 80 ? "extension" : "adopted";
  const rec = `${team.wins}-${team.losses}`;
  const ranked = [...data.teams].sort((x, y) => x.rank - y.rank);
  const rival =
    (team.rank === 1 ? ranked.find((t) => t.rank === 2) : ranked.find((t) => t.rank === team.rank - 1)) ??
    ranked.find((t) => t.rosterId !== team.rosterId) ??
    team;
  const R = ownerOf(rival);
  const mine = data.stories.filter((st) => st.rosterId === team.rosterId);
  const addStory = mine.find((st) => st.added.length);
  // A recent pickup who is still on the roster can walk in and introduce himself.
  const newGuy: Player | undefined = addStory
    ? team.players.find((p) => p.name === addStory.added[0] && p.pos !== "DEF")
    : undefined;
  const dropped = mine.find((st) => st.dropped.length)?.dropped[0];
  const starter = team.players.find((p) => p.starter && p.pos !== "DEF" && p.pos !== "K");
  // The roster decision the Owner's obsession gets to judge.
  const target = newGuy
    ? { p: newGuy.name, v: "picked up" }
    : dropped
      ? { p: dropped, v: "dropped" }
      : starter
        ? { p: starter.name, v: "started" }
        : { p: "a kicker", v: "started" };
  return { O, R, mgr, a, tier, verdict, rec, rival, newGuy, dropped, starter, target, mine };
}

/* Stage positions. The core of the scene lives between x 280 and 900. */
const X = { owner: 640, assistant: 860, gm: 420, guard: 500, lackey: 290, commish: 960, newGuy: 300 };

/* ------------------------------------------------------------------ */
/* The scene                                                           */
/* ------------------------------------------------------------------ */

function scene(ctx: RoomCtx): Beat[] {
  const { team, data } = ctx;
  const f = facts(ctx);
  const { O, R, mgr, tier, verdict, rec, rival, newGuy, target } = f;
  const s = team.streak;
  const B: Beat[] = [];
  const b = (who: string, text?: string, extra: Omit<Beat, "who" | "text"> = {}) => B.push({ who, text, ...extra });

  // The loop: the Owner summons the GM, the review happens, and he forgets and summons him again.
  // So the scene opens on the summons arriving and closes on the next summons.

  // Shared bit: the recent pickup walks in and the Owner's obsession judges him.
  const newGuyBit = () => {
    if (!newGuy) return false;
    b("owner", `Who in God's name is ${newGuy.name}?`);
    b("newguy", `Me, sir! ${mgr} just picked me up!`, { do: "enter", to: X.newGuy });
    b("owner", O.obsess(newGuy.name, "picked up"), { do: "shake" });
    b("newguy", "...I'll see myself out.", { do: "exit" });
    return true;
  };

  if (tier === "low") {
    // PREMISE: the Owner has already hired his obsession as the new GM; the review is a firing with extra steps.
    b("assistant", "He's coming up, sir. Please put down the cane. Remember last time.", { do: "shake" });
    b("owner", "SEND. HIM. IN.", { fx: "quake", do: "shake" });
    b("gm", "Morning, sir! Love the... moose.", { do: "enter", to: X.gm });
    if (s < 0) {
      const guess = -s > 2 ? -s - 2 : -s + 2;
      b("owner", `We've lost, what, ${guess} in a row?`);
      b("assistant", `${-s}, sir.`, { pause: 500 });
      b("owner", `${-s}?! DOUG, GET MY OTHER CANE.`, { do: "jump", fx: "quake" });
    } else {
      b("owner", "We're winning, I'm told. Tell me we're winning, Doug.");
      b("assistant", `We're ${rec}, sir.`, { pause: 500 });
      b("owner", `${rec}?! THAT'S NOT A RECORD, THAT'S A CONFESSION.`, { do: "jump", fx: "quake" });
    }
    if (!newGuyBit()) b("owner", O.obsess(target.p, target.v));
    b("gm", "Sir, with respect, that's not really how fantasy works—");
    b("owner", "You're FIRED.", { fx: "flash" });
    b("gm", "Who's even going to replace me?!", { do: "shake" });
    b("owner", O.replace);
    b("assistant", O.retort);
    b("owner", "TINY!", { fx: "quake" });
    b("guard", "Elevator's this way, champ.", { do: "enter", to: X.guard });
    b("gm", "I'm not going anywhere. I have a plan for next week!");
    b("guard", "Course you do.", { do: "fight", with: "gm" });
    b("gm", "My lanyard...", { do: "exit" });
    b("guard", undefined, { do: "exit" });
    b("owner", O.firedButton);
    b("owner", "Now where's the GM? Get him up here. I want to fire him.");
    return B;
  }

  if (tier === "mid") {
    // PREMISE: the Owner can't remember who the GM is, every review turns into his obsession,
    // and he vanishes into the elevator with a rival owner to "negotiate".
    b("assistant", `The GM's on his way, sir. Please: football. Not the ${O.thing}.`, { do: "shake" });
    b("gm", "You wanted to see me, sir?", { do: "enter", to: X.gm });
    b("owner", "Who the hell are you?");
    b("assistant", `Your GM, sir. We're ${rec}.`);
    b("owner", `${rec}? Is that good? Doug, make a face so I know.`, { do: "shake" });
    if (!newGuyBit()) b("owner", O.obsess(target.p, target.v));
    b("gm", `Sir, with respect, the ${O.thing} has nothing to do with—`);
    // Collusion gag: only the two fictional owners, innuendo only.
    b("rival", `${O.short}. Care to... negotiate? In the elevator?`, { do: "enter", to: X.lackey });
    b("owner", "Doug, hold my calls.", { do: "walk", to: X.lackey + 70 });
    b("rival", undefined, { do: "exit" });
    b("owner", undefined, { do: "exit" });
    b("gm", "Are they—", { pause: 400 });
    b("assistant", "Negotiating. Don't.", { pause: 900 });
    b("owner", "Hat's on backwards. Don't ask.", { do: "enter", to: X.owner - 60 });
    b("rival", "We negotiated. Vigorously.", { do: "enter", to: X.lackey });
    const trade = data.stories.find((st) => st.rosterId === team.rosterId && st.kind === "trade");
    if (trade && trade.dropped.length && trade.added.length) {
      b("assistant", `So we gave up ${trade.dropped[0]} for ${trade.added[0]}?`);
      b("owner", "And a handshake. A long one.");
    } else {
      b("owner", `Doug, wire ${R.short} ${O.bribe}. Weekly. Forever.`);
      b("commish", "Deal approved. I saw nothing. I was never here.", { do: "enter", to: X.commish });
      b("commish", undefined, { do: "exit" });
    }
    b("rival", "Pleasure doing business.", { do: "exit" });
    b("owner", `Final warning, ${mgr}. Next time: ${O.replace} TINY!`);
    b("guard", undefined, { do: "enter", to: X.guard });
    b("guard", undefined, { do: "jump", fx: "quake" });
    b("gm", undefined, { do: "fall", pause: 400 });
    b("owner", "Then the review went well. Doug, book him again.");
    return B;
  }

  // PREMISE: the Owner's love is more terrifying than his rage; he buries the GM in his obsession.
  b("assistant", "Sir is smiling again. I don't know what happens next.", { do: "shake" });
  b("owner", "WHERE IS MY BOY?!", { do: "cheer" });
  b("gm", "You wanted to see me, sir?", { do: "enter", to: X.gm });
  b("owner", `${team.wins + team.losses} and OH! Undefeated!`);
  b("assistant", `There were ${team.losses} losses, sir.`);
  b("owner", "Doug, you're fired.");
  b("assistant", "Third time this week, sir.", { pause: 300 });
  b("owner", `A raise! A car! And ${O.gift}!`, { do: "cheer" });
  b("gm", "...Thank you?", { do: "shake" });
  if (rival.rosterId !== team.rosterId) {
    b("lackey", `${R.short} of ${rival.name} wants to buy your GM. Name a price.`, { do: "enter", to: X.lackey });
    b("owner", "Here's my price.", { do: "fight", with: "lackey" });
    b("owner", `Tell ${R.short} his ${R.thing} is a FRAUD.`, { do: "cheer" });
    b("lackey", undefined, { do: "getup" });
    b("lackey", "Noted.", { do: "exit" });
  }
  if (verdict === "adopted") {
    b("owner", `${mgr}, I'm adopting you. Legally. You're my son and heir.`);
    b("gm", "Sir, I really don't think—");
    b("owner", "Come here, son.", { do: "walk", to: X.gm + 110 });
    b("gm", undefined, { do: "fall", fx: "flash", pause: 400 });
    b("assistant", "He's fainted, sir.");
    b("owner", O.faintButton);
  } else {
    b("owner", `Ten-year extension, ${mgr}. And you'll live here now. With me.`);
    b("gm", "Ten years! I—wait. Live here?", { do: "cheer" });
    b("owner", "In the moose room. Forever.", { do: "walk", to: X.gm + 110 });
    b("gm", undefined, { do: "fall", fx: "flash", pause: 400 });
    b("owner", "He's thrilled.");
  }
  b("owner", "Doug, send for my boy. I miss him already.", { do: "walk", to: X.owner });
  return B;
}

/* ------------------------------------------------------------------ */
/* Cast                                                                */
/* ------------------------------------------------------------------ */

const GM_MOOD: Record<Tier, Mood> = { low: "panic", mid: "sad", high: "happy" };
const OWNER_MOOD: Record<Tier, Mood> = { low: "angry", mid: "neutral", high: "happy" };

function people(ctx: RoomCtx): NpcSpec[] {
  const { team } = ctx;
  const f = facts(ctx);
  const { O, R, mgr, a, tier, verdict, rec, rival, newGuy, target } = f;

  const list: NpcSpec[] = [
    {
      id: "owner", name: O.name, role: "Owner", look: cast("owner"), x: X.owner, scale: 0.8,
      behavior: tier === "low" ? "pace" : "idle", range: 25, speed: 45, mood: OWNER_MOOD[tier], voice: "owner",
      lines: [
        O.brag,
        O.obsess(target.p, target.v),
        tier === "low" ? `${a}% approval. Everything else I own is at a hundred.` : tier === "high" ? `${a}% approval! Higher than my heart surgeon!` : `${rec}. In my day we didn't have records. We had duels.`,
        `I'd replace the GM with ${O.replace}`,
      ],
    },
    {
      id: "assistant", name: "Doug", role: "Assistant", look: cast("kevin"), x: X.assistant, scale: 0.9,
      behavior: "idle", facing: -1, mood: "panic", voice: "kevin",
      lines: [
        `He thinks fantasy points are money. ${team.points.toFixed(1)} of them. He tried to deposit them.`,
        `Sir's mood: ${tier === "low" ? "incandescent" : tier === "mid" ? "suspicious of the furniture" : "terrifyingly fond"}.`,
        `If he says "${O.thing}" one more time I'm taking the stairs.`,
        "He calls me Doug. My name is Doug. It's the one thing he gets right.",
      ],
    },
    {
      id: "gm", name: mgr, role: "GM", look: gmLook(team), x: X.gm, offstage: true, mood: GM_MOOD[tier], voice: "gm",
      lines: [
        `${rec}. He keeps calling me "the football one."`,
        `Every review turns into the ${O.thing}. Every single one.`,
        verdict === "fired" ? "Tiny's been stretching. That's never good." : verdict === "adopted" ? "He's adopting me. I didn't ask. Nobody asks him anything." : "If I see Tiny cracking his knuckles, I'm running.",
      ],
    },
    {
      id: "guard", name: "Tiny", role: "Security", look: cast("bartender"), x: X.guard, scale: 1.02, offstage: true, facing: -1,
      mood: tier === "low" ? "angry" : "neutral", voice: "bartender",
      lines: [`Name's Tiny. Under 25% approval, I carry the GM out. It's ${a}.`, "Nobody touches the safe. Nobody touches the horse painting.", "Mostly I carry him up the stairs when the gold elevator's stuck."],
    },
    {
      id: "commish", name: "The Commissioner", role: "Commissioner", look: cast("commish"), x: X.commish, offstage: true, facing: -1, mood: "smug", voice: "commish",
      lines: ["Love this office. Love the safe. Love what's in the safe.", `I can't change ${rec}. I can, however, accept ${O.bribe}.`, "Every owner in this league is this guy. I've seen inside twelve safes."],
    },
    {
      id: "lackey", name: `Chet (${R.short}'s guy)`, role: "Rival lackey", look: cast("rick"), x: X.lackey, scale: 0.92, offstage: true, mood: "smug", voice: "rick",
      lines: [`I work for ${R.short} of ${rival.name}. I'm here to gloat.`, `${R.short} says your owner is a senile oil puddle. His words.`, `My boss thinks his ${R.thing} is better than your ${O.thing}. It is.`],
    },
  ];
  list.push({
    id: "rival", name: R.name, role: "Rival owner", look: cast("owner"), x: X.lackey, scale: 0.78, offstage: true, mood: "smug", voice: "owner",
    lines: [`I own ${rival.name}. Your owner and I were just... negotiating.`, `My ${R.thing} is better than his ${O.thing}. Write that down.`, "The elevator is soundproof. That's all I'll say."],
  });
  if (newGuy) {
    list.push({
      id: "newguy", name: newGuy.name, role: "New signing", look: playerLook(newGuy, team), x: X.newGuy, offstage: true, mood: "panic", voice: "player",
      lines: [`${mgr} picked me up. The owner asked if I was a ${O.thing}.`, "Nobody told me there'd be a moose.", "I just want to know if I'm starting."],
    });
  }
  return list;
}

/* ------------------------------------------------------------------ */
/* Overlays: the approval gauge, the GM's portrait, the stadium model  */
/* ------------------------------------------------------------------ */

const SIGN = { fontFamily: "var(--font-bebas), Impact, sans-serif" } as const;
const INK = "#0f172a";

function Gauge({ a }: { a: number }) {
  // Big brass dial hung over the antler wall.
  const cx = 250;
  const cy = 170;
  const r = 66;
  const ang = Math.PI * (1 - a / 100);
  const nx = cx + Math.cos(ang) * (r - 10);
  const ny = cy - Math.sin(ang) * (r - 10);
  const arc = (from: number, to: number) => {
    const p = (v: number) => {
      const t = Math.PI * (1 - v / 100);
      return `${cx + Math.cos(t) * r} ${cy - Math.sin(t) * r}`;
    };
    return `M ${p(from)} A ${r} ${r} 0 0 1 ${p(to)}`;
  };
  const col = a < 25 ? "#dc2626" : a <= 60 ? "#d97706" : "#16a34a";
  return (
    <g>
      <rect x={cx - 92} y={88} width={184} height={160} rx={14} fill="#b8860b" stroke={INK} strokeWidth={4} />
      <rect x={cx - 84} y={96} width={168} height={144} rx={9} fill="#fdf6e3" stroke={INK} strokeWidth={2} />
      <path d={arc(0, 25)} stroke="#dc2626" strokeWidth={15} fill="none" />
      <path d={arc(25, 60)} stroke="#f59e0b" strokeWidth={15} fill="none" />
      <path d={arc(60, 100)} stroke="#16a34a" strokeWidth={15} fill="none" />
      <g>
        <line x1={cx} y1={cy} x2={nx} y2={ny} stroke={INK} strokeWidth={5} strokeLinecap="round" />
        <animateTransform attributeName="transform" type="rotate" values={`-3 ${cx} ${cy}; 3 ${cx} ${cy}; -3 ${cx} ${cy}`} dur={a < 25 ? "0.25s" : "1.2s"} repeatCount="indefinite" />
      </g>
      <circle cx={cx} cy={cy} r={7} fill={INK} />
      <text x={cx} y={cy + 56} textAnchor="middle" fontSize={56} fill={col} stroke={INK} strokeWidth={1.2} style={SIGN}>{a}%</text>
      <text x={cx} y={cy + 76} textAnchor="middle" fontSize={22} fill={INK} style={SIGN} letterSpacing={1}>APPROVAL</text>
    </g>
  );
}

function Portrait({ team, a }: { team: Team; a: number }) {
  // The GM's portrait, hung on the corner of the horse painting.
  const cx = 0;
  const cy = 0;
  const face = team.avatar ? team.avatar.replace("/thumbs/", "/") : null;
  return (
    <g transform="translate(545 186) scale(1.45)">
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
        <g transform={`rotate(-10 ${cx} ${cy + 30})`}>
          <rect x={cx - 34} y={cy + 20} width={68} height={22} fill="#fde047" stroke={INK} strokeWidth={1.5} />
          <text x={cx} y={cy + 37} textAnchor="middle" fontSize={17} fill={INK} style={SIGN}>ON NOTICE</text>
        </g>
      ) : (
        <g className="bob">
          <ellipse cx={cx} cy={cy - 45} rx={24} ry={6} fill="none" stroke="#fde047" strokeWidth={6} opacity={0.5} />
          <ellipse cx={cx} cy={cy - 45} rx={24} ry={6} fill="none" stroke="#facc15" strokeWidth={3.5} />
        </g>
      )}
    </g>
  );
}

function StadiumModel({ team }: { team: Team }) {
  // A scale model of the stadium on a pedestal. It burns when the real team is on fire.
  const cx = 1190;
  const top = 318;
  return (
    <g>
      <rect x={cx - 30} y={top + 12} width={60} height={74} fill="#7f1d1d" stroke={INK} strokeWidth={3} />
      <rect x={cx - 36} y={top + 4} width={72} height={12} fill="#d4a017" stroke={INK} strokeWidth={2.5} />
      <rect x={cx - 36} y={top + 82} width={72} height={8} fill="#d4a017" stroke={INK} strokeWidth={2.5} />
      <ellipse cx={cx} cy={top} rx={34} ry={12} fill="#94a3b8" stroke={INK} strokeWidth={2.5} />
      <ellipse cx={cx} cy={top - 4} rx={26} ry={7} fill="#16a34a" stroke={INK} strokeWidth={1.5} />
      {team.effects.statue && (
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
    </g>
  );
}

function Background(ctx: RoomCtx) {
  return (
    <>
      <image href="/art/owner.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />
      <Gauge a={ctx.team.approval} />
      <Portrait team={ctx.team} a={ctx.team.approval} />
      <StadiumModel team={ctx.team} />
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
    return `${f.O.name} (${f.a}% approval) ${v} ${f.mgr}. Mostly he wants to talk about his ${f.O.thing}.`;
  },
  npcs: people,
  script: scene,
  Background,
};

export default room;
