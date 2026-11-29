import { cast, gmLook } from "../Character";
import type { Beat, NpcSpec, RoomCtx, RoomDef, Story, Team } from "../types";

/* ------------------------------------------------------------------ */
/* Fines engine: every charge is triggered by a real league fact.      */
/* Only the penalties are fictional.                                   */
/* ------------------------------------------------------------------ */

type Code =
  | "lose5"
  | "quickcut"
  | "moves"
  | "lowpts"
  | "noname"
  | "luck"
  | "abandon"
  | "lose3"
  | "trade"
  | "unlucky"
  | "idle"
  | "celebrate"
  | "none";

type Fine = {
  code: Code;
  team: Team;
  charge: string;
  detail: string;
  penalty: string;
  waived: boolean;
  weight: number;
  /** Player named in the charge, if any. */
  player?: string;
};

const PENALTIES = [
  "$4,000 in Monopoly money",
  "37 Chuck E. Cheese tokens",
  "Waiver priority set to never",
  "$1,200, paid to me personally",
  "Banned from the snack table",
  "Must call me Your Excellency",
  "A notarized apology, in cursive",
  "I pick your kicker",
  "Two weeks of group-chat silence",
  "All remaining optimism, seized",
  "$9,000 or one good sandwich",
  "40 hours dusting the trophy case",
  "Forfeits the next 3 coin tosses",
  "$500 per loss, retroactively",
  "The janitor sets your lineup",
];

const WEIGHT: Record<Code, number> = {
  lose5: 9,
  quickcut: 8,
  moves: 7,
  lowpts: 7,
  noname: 6,
  luck: 6,
  abandon: 5,
  lose3: 5,
  trade: 4,
  unlucky: 4,
  idle: 3,
  celebrate: 2,
  none: 0,
};

const pts = (n: number) => n.toFixed(1);
const rec = (t: Team) => `${t.wins}-${t.losses}`;
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

function penaltyFor(t: Team, code: Code, i: number) {
  return PENALTIES[(t.rosterId * 7 + code.length * 3 + i * 5) % PENALTIES.length];
}

function teamStories(data: RoomCtx["data"], t: Team): Story[] {
  return data.stories.filter((s) => s.rosterId === t.rosterId);
}

const QUICK = /releases (.+?) (\d+ minutes|an hour|\d+ hours) after signing him/;

function finesFor(t: Team, ctx: RoomCtx): Fine[] {
  const { data } = ctx;
  const teams = data.teams;
  const byPts = [...teams].sort((a, b) => b.points - a.points);
  const ptsRank = byPts.findIndex((x) => x.rosterId === t.rosterId) + 1;
  const lowest = byPts[byPts.length - 1];
  const stories = teamStories(data, t);
  const out: Omit<Fine, "team" | "penalty" | "waived" | "weight">[] = [];

  if (t.streak <= -5)
    out.push({ code: "lose5", charge: "Conduct detrimental to winning", detail: `${-t.streak} straight losses` });
  else if (t.streak <= -3)
    out.push({ code: "lose3", charge: "Loitering in the loss column", detail: `${-t.streak} straight losses` });

  // Signed and cut the same player: league.ts already measures the real gap for us.
  const quick = stories.map((s) => QUICK.exec(s.headline)).find(Boolean);
  if (quick) {
    out.push({ code: "quickcut", charge: "Catch and release", detail: `Cut ${quick[1]} ${quick[2]} after signing him`, player: quick[1] });
  } else {
    const added = new Set(stories.flatMap((s) => s.added));
    const both = stories.flatMap((s) => s.dropped).find((n) => added.has(n) && n !== "an unnamed player");
    if (both) out.push({ code: "quickcut", charge: "Catch and release", detail: `Signed and cut ${both}`, player: both });
  }

  if (t.moves >= 4) out.push({ code: "moves", charge: "Transaction abuse", detail: `${t.moves} roster moves in 7 days` });
  if (lowest.rosterId === t.rosterId)
    out.push({ code: "lowpts", charge: "Offensive inactivity", detail: `Fewest points in the league (${pts(t.points)})` });
  if (t.name.trim().toLowerCase() === t.manager.trim().toLowerCase())
    out.push({ code: "noname", charge: "Failure to name a franchise", detail: `Team is just called "${short(t.name, 18)}"` });
  if (ptsRank - t.rank >= 2)
    out.push({ code: "luck", charge: "Suspiciously good luck", detail: `#${t.rank} in standings, #${ptsRank} in points` });
  if (t.rank - ptsRank >= 2)
    out.push({ code: "unlucky", charge: "Scoring without a permit", detail: `#${ptsRank} in points, #${t.rank} in standings` });

  const abandon = stories.find((s) => s.kind !== "trade" && !s.added.length && s.dropped.length);
  if (abandon)
    out.push({ code: "abandon", charge: "Abandoning a roster spot", detail: `Dropped ${abandon.dropped[0]}, signed no one`, player: abandon.dropped[0] });
  if (stories.some((s) => s.kind === "trade"))
    out.push({ code: "trade", charge: "Unlicensed trading", detail: "Made a trade nobody asked for" });
  if (t.moves === 0 && t.rank > teams.length / 2)
    out.push({ code: "idle", charge: "Dereliction of duty", detail: `Zero moves in 7 days while ${rec(t)}` });
  if (t.streak >= 3) out.push({ code: "celebrate", charge: "Excessive celebration", detail: `${t.streak}-game win streak` });

  if (!out.length) out.push({ code: "none", charge: "Existing without a permit", detail: `${rec(t)}, #${t.rank}, nothing to report` });

  const waived = t.rank === 1;
  return out
    .map((f, i) => ({
      ...f,
      team: t,
      weight: WEIGHT[f.code],
      waived,
      penalty: waived ? "WAIVED. Friend of the office." : penaltyFor(t, f.code, i),
    }))
    .sort((a, b) => b.weight - a.weight);
}

/** A manager's defence, in their own words, against a specific charge. Variants keep the hearing from repeating. */
function defense(f: Fine): string {
  const t = f.team;
  const n = Math.abs(t.streak);
  const p = f.player;
  const options: Record<Code, string[]> = {
    moves: [
      `${t.moves} moves is called being proactive, you corrupt bastard.`,
      `${t.moves} moves in a week isn't abuse, it's cardio.`,
    ],
    lose5: [
      `${n} straight losses isn't misconduct, it's a lifestyle. Fine the schedule.`,
      `${n} in a row? I'm building suspense. You're welcome.`,
    ],
    lose3: [
      `${n} in a row is a slump. Slumps are protected. I read that somewhere.`,
      `${n} straight losses is a phase. My whole season is a phase.`,
    ],
    noname: [
      "My name IS the team name. It's called branding, dumbass.",
      "I don't need a team name. People know who I am. Mostly from that board.",
    ],
    lowpts: [
      `${pts(t.points)} points is a rebuild. Points are a social construct anyway.`,
      "Fewest points? Somebody has to hold the floor up. You're welcome, everyone.",
    ],
    quickcut: [
      `${p} looked better on the waiver wire. EVERYBODY looks better on the waiver wire.`,
      `I gave ${p} a chance. A short chance. That still counts as a chance!`,
      `Cutting ${p} was a business decision. The business is panic.`,
    ],
    luck: [
      "It's not luck, it's scheduling genius. Look it up. Don't look it up.",
      "Luck? I call it reading the schedule and praying really hard.",
    ],
    unlucky: [
      "I score more than half this league, I lose anyway, and I'M the one getting fined?",
      "I put up points every week and lose. Fine the fucking schedule, not me!",
    ],
    abandon: [
      `I didn't abandon shit. I'm holding that spot open for the right guy. Not ${p}.`,
      `Dropping ${p} and signing nobody IS a move. It's called minimalism.`,
    ],
    trade: [
      "It was a fair trade! Ask the other guy. Actually, do not ask the other guy.",
      "That trade was a masterpiece. You're just not cultured enough to see it.",
    ],
    idle: [
      "I wasn't idle, I was being patient. The strategy is losing slowly.",
      "Zero moves is a move. It's the move of a man at peace with his choices.",
    ],
    celebrate: [
      `I'm on a ${n}-game win streak and I'm not allowed to be happy?`,
      `${n} straight wins and I'M the problem? Go fine the losers!`,
    ],
    none: ["I haven't even DONE anything!"],
  };
  const list = options[f.code];
  return list[t.rosterId % list.length];
}


/* ------------------------------------------------------------------ */
/* Who is in the room                                                  */
/* ------------------------------------------------------------------ */

type Variant = "pardoned" | "roll" | "collapse" | "meh";

function analyze(ctx: RoomCtx) {
  const { data, team } = ctx;
  const sorted = [...data.teams].sort((a, b) => a.rank - b.rank);
  const leader = sorted[0];
  const fines = new Map(data.teams.map((t) => [t.rosterId, finesFor(t, ctx)]));
  const finesOf = (t: Team) => fines.get(t.rosterId) ?? [];
  const isLeader = team.rosterId === leader.rosterId;
  const live = (t: Team) => finesOf(t).filter((f) => !f.waived && f.code !== "none");
  const score = (t: Team) => live(t).reduce((s, f) => s + f.weight, 0);
  // The two managers dragged in to be charged: the most fined, worst streak first.
  const accused = data.teams
    .filter((t) => t.rosterId !== team.rosterId && t.rosterId !== leader.rosterId)
    .sort((a, b) => score(b) - score(a) || a.streak - b.streak || b.rank - a.rank)
    .slice(0, 2);
  const mine = finesOf(team);
  // Each accused manager gets a different kind of charge from the defendant's, so the hearing never repeats.
  const used = new Set([mine[0].code]);
  const featured = new Map<number, Fine>();
  for (const c of accused) {
    const list = finesOf(c);
    const pick = list.find((f) => !used.has(f.code)) ?? list[0];
    used.add(pick.code);
    featured.set(c.rosterId, pick);
  }
  const charge = (t: Team) => featured.get(t.rosterId) ?? finesOf(t)[0];
  const n = data.teams.length;
  const variant: Variant = isLeader
    ? "pardoned"
    : team.rank <= 3 || team.streak >= 3
      ? "roll"
      : team.streak <= -3 || team.rank > n - 3
        ? "collapse"
        : "meh";
  const totalFines = data.teams.reduce((s, t) => s + live(t).length, 0);
  return { sorted, leader, finesOf, charge, isLeader, accused, mine, variant, totalFines };
}

/* ------------------------------------------------------------------ */
/* Overlays: the standings board (hero) and one big fine slip          */
/* ------------------------------------------------------------------ */

const BEBAS = { fontFamily: "var(--font-bebas), Impact, sans-serif" };
const INK = "#0f172a";
const GOLD = "#e3b94a";

function wrap(s: string, n: number, max: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of s.split(" ")) {
    if (cur && (cur + " " + w).length > n) {
      out.push(cur);
      cur = w;
    } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) out.push(cur);
  if (out.length > max) {
    const kept = out.slice(0, max);
    kept[max - 1] = short(`${kept[max - 1]} ${out.slice(max).join(" ")}`, n);
    return kept;
  }
  return out;
}

/** Top 4, the followed team, and the bottom 2, with a gap marker where rows are skipped. */
function Standings({ data, team }: RoomCtx) {
  const sorted = [...data.teams].sort((a, b) => a.rank - b.rank);
  const keep = new Set([...sorted.slice(0, 4), ...sorted.slice(-2), team].map((t) => t.rosterId));
  const rows: (Team | null)[] = [];
  sorted.forEach((t, i) => {
    if (keep.has(t.rosterId)) rows.push(t);
    else if (i > 0 && keep.has(sorted[i - 1].rosterId)) rows.push(null);
  });
  const x0 = 146;
  const w = 290;
  const y0 = 142;
  const head = 30;
  const rowH = Math.min(26, (196 - head) / rows.length);
  const h = head + rowH * rows.length;
  return (
    <g style={BEBAS}>
      <rect x={x0 - 6} y={y0 - 6} width={w + 12} height={h + 12} rx={4} fill="#5b3a1a" stroke={INK} strokeWidth={2.5} />
      <rect x={x0} y={y0} width={w} height={h} fill="#163d26" stroke={GOLD} strokeWidth={2} />
      <text x={x0 + w / 2} y={y0 + 24} textAnchor="middle" fontSize={24} fill={GOLD} letterSpacing={2}>
        STANDINGS · WEEK {data.week}
      </text>
      <line x1={x0} x2={x0 + w} y1={y0 + head} y2={y0 + head} stroke={GOLD} strokeWidth={1.5} />
      {rows.map((t, i) => {
        const y = y0 + head + rowH * i;
        if (!t)
          return (
            <text key={`gap${i}`} x={x0 + w / 2} y={y + rowH * 0.75} textAnchor="middle" fontSize={rowH * 0.85} fill={GOLD} opacity={0.6}>
              · · ·
            </text>
          );
        const me = t.rosterId === team.rosterId;
        const fill = me ? INK : "#f5ecd0";
        return (
          <g key={t.rosterId}>
            {me && <rect x={x0 + 2} y={y + 1} width={w - 4} height={rowH - 2} fill="#facc15" />}
            <g fontSize={rowH * 0.86} fill={fill}>
              <text x={x0 + 18} y={y + rowH * 0.82} textAnchor="middle">{t.rank}</text>
              <text x={x0 + 36} y={y + rowH * 0.82}>
                {short(t.name, 19)}
                {t.rank === 1 ? " ★" : ""}
              </text>
              <text x={x0 + w - 12} y={y + rowH * 0.82} textAnchor="end">{rec(t)}</text>
            </g>
            {me && (
              <text x={x0 + w + 10} y={y + rowH * 0.85} fontSize={rowH} fill="#facc15" stroke={INK} strokeWidth={1} className="blink">◀</text>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** One big citation for the followed manager, pinned over the cork board. */
function FineSlip(ctx: RoomCtx) {
  const f = analyze(ctx).mine[0];
  const x = 978;
  const y = 140;
  const w = 146;
  const charge = wrap(f.charge.toUpperCase(), 15, 3);
  const pen = wrap(f.penalty.toUpperCase(), 17, 3);
  const h = 34 + 26 + charge.length * 23 + pen.length * 20 + 12;
  return (
    <g style={BEBAS} transform={`rotate(-2 ${x + w / 2} ${y})`}>
      <rect x={x + 4} y={y + 4} width={w} height={h} fill="#000" opacity={0.3} />
      <rect x={x} y={y} width={w} height={h} fill="#fffbe6" stroke={INK} strokeWidth={2} />
      <rect x={x} y={y} width={w} height={32} fill="#b91c1c" stroke={INK} strokeWidth={2} />
      <text x={x + w / 2} y={y + 26} textAnchor="middle" fontSize={28} fill="#fff" letterSpacing={3}>
        {f.waived ? "PARDONED" : "FINED"}
      </text>
      <text x={x + w / 2} y={y + 56} textAnchor="middle" fontSize={22} fill={INK}>
        {short(f.team.manager, 14)}
      </text>
      {charge.map((l, i) => (
        <text key={`c${i}`} x={x + w / 2} y={y + 80 + i * 23} textAnchor="middle" fontSize={22} fill="#1e3a8a">{l}</text>
      ))}
      {pen.map((l, i) => (
        <text key={`p${i}`} x={x + w / 2} y={y + 86 + charge.length * 23 + i * 20} textAnchor="middle" fontSize={20} fill="#b91c1c">{l}</text>
      ))}
      <circle cx={x + w / 2} cy={y + 3} r={5} fill="#dc2626" stroke={INK} strokeWidth={1.2} />
    </g>
  );
}

function Background(ctx: RoomCtx) {
  return (
    <>
      <image href="/art/office.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />
      <Standings {...ctx} />
      <FineSlip {...ctx} />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Room                                                                */
/* ------------------------------------------------------------------ */

const DOCK = 470; // the defendant
const BENCH = 665; // the Commissioner, in front of his desk
const WITNESS = 790; // where the accused and the leader stand
const CLERK = 885;
const SHREDDER = 1100;

const room: RoomDef = {
  id: "office",
  name: "League Office",
  width: 1260,
  floorY: 475,
  spawnX: 300,
  charScale: 0.85,
  doors: [{ x: 58, to: "hub", label: "Main Street" }],

  blurb: (ctx) => {
    const a = analyze(ctx);
    const f = a.mine[0];
    if (a.isLeader) return `${ctx.team.manager} is #1, so every charge is waived. Everyone else is getting thrown out.`;
    return `Kangaroo court in session: ${ctx.team.manager} charged with "${f.charge.toLowerCase()}".`;
  },

  npcs: (ctx) => {
    const { team } = ctx;
    const a = analyze(ctx);
    const f = a.mine[0];
    const L = a.leader;
    const list: NpcSpec[] = [
      {
        id: "commish",
        name: "The Commissioner",
        look: cast("commish"),
        x: BENCH,
        scale: 1.05,
        facing: -1,
        mood: "smug",
        behavior: "idle",
        voice: "commish",
        lines: [
          `Order! ${a.totalFines} open violations, and not one of them is ${L.manager}'s. That's integrity.`,
          `${team.manager}, your file is thicker than your bench.`,
          "I'm not corrupt. I'm decisive, and the league leader agrees with every decision.",
          "Fines are payable in cash, Venmo, or public humiliation in the group chat.",
        ],
      },
      {
        id: "clerk",
        name: "Clerk Dennis",
        look: cast("kevin"),
        x: CLERK,
        facing: -1,
        mood: "neutral",
        behavior: "idle",
        voice: "kevin",
        lines: [
          `Take a number. We're serving #1. It's ${L.manager}. It's always ${L.manager}.`,
          "Form 27B, Request to Stop Losing. Pre-denied. I stamp them in batches.",
          "Appeals take six to eight business weeks. Good luck with that.",
        ],
      },
      {
        id: "gm",
        name: team.manager,
        look: gmLook(team),
        x: DOCK,
        facing: 1,
        // Marched in from the left door at the start of every loop, since the scene ends with him moved, flattened or thrown out.
        offstage: true,
        mood: a.variant === "collapse" ? "panic" : a.variant === "meh" ? "angry" : "smug",
        behavior: "idle",
        voice: "gm",
        lines: [
          f.waived ? `${f.charge}? Waived. Everything I do is waived.` : `${f.charge}? It's bullshit and I brought a PowerPoint.`,
          defense(f),
          `Why has ${a.isLeader ? "nobody" : L.manager} ever paid a fine? Think about it.`,
        ],
      },
      ...a.accused.map(
        (c, i): NpcSpec => ({
          id: `c${i}`,
          name: c.manager,
          look: gmLook(c),
          x: WITNESS,
          facing: -1,
          offstage: true,
          mood: c.streak < 0 ? "angry" : "neutral",
          behavior: "idle",
          voice: "gm",
          lines: [defense(a.charge(c)), `This is a kangaroo court and ${L.manager} is the kangaroo.`, "I'm telling the group chat."],
        }),
      ),
      {
        id: "janitor",
        name: "Earl",
        look: cast("janitor"),
        x: SHREDDER,
        facing: 1,
        offstage: true,
        mood: "sad",
        behavior: "idle",
        voice: "janitor",
        lines: [
          `Shredding the ${team.manager} appeal. The Commissioner said "file it." This is filing.`,
          "I've seen things go in that shredder. Trade offers. Real ones. Gone.",
          "I don't get paid enough to un-see that waiver activity.",
        ],
      },
    ];
    if (!a.isLeader)
      list.push({
        id: "leader",
        name: L.manager,
        look: gmLook(L),
        x: WITNESS,
        facing: -1,
        offstage: true,
        mood: "smug",
        behavior: "idle",
        voice: "gm",
        lines: ["Clean living. Zero fines.", "The Commish and I have a lot in common. Mostly winning.", "Excuse me, my snack platter is here."],
      });
    return list;
  },

  // The court never adjourns: the loop's last beat ("What envelope?") rolls straight into "Next case!".
  script: (ctx) => {
    const { team } = ctx;
    const a = analyze(ctx);
    const f = a.mine[0];
    const me = short(team.manager, 16);
    const L = short(a.leader.manager, 16);
    const B: Beat[] = [];
    const add = (b: Beat) => B.push(b);
    const [c0, c1] = a.accused;
    const cf0 = a.charge(c0);
    const cf1 = a.charge(c1);

    const open = () => add({ who: "commish", fx: "quake", text: `Next case! ${me}, charged with ${f.charge.toLowerCase()}.` });
    // An accused manager storms in, gets one gavel-slam ruling and is thrown out.
    const accused0 = (text = defense(cf0)) => {
      add({ who: "c0", do: "enter", to: WITNESS, text });
      add({ who: "commish", fx: "quake", text: `${cf0.charge}. ${cf0.penalty}. OUT!` });
    };
    const accused1 = () => {
      add({ who: "c1", do: "enter", to: WITNESS, text: `${L} is the real criminal and everybody knows it!` });
      add({ who: "commish", fx: "quake", text: `${cf1.charge}, plus slander. OUT!` });
    };
    // The league leader strolls in with an envelope that literally says BRIBE, and strolls out pardoned.
    const bribe = (exit = true) => {
      add({ who: "leader", do: "enter", to: WITNESS, text: `Morning, Commish. Your envelope marked "BRIBE."` });
      add({ who: "commish", text: "Bless you. Pardoned. For everything. Forever." });
      if (exit) add({ who: "leader", do: "exit", text: "Wasn't even charged. Love it here." });
    };
    // Button: the janitor shreds the evidence and walks off with the bribe. Flows back into "Next case!".
    const shred = (offer = "Shredding the evidence, boss.") => {
      add({ who: "janitor", do: "enter", to: SHREDDER, text: offer });
      add({ who: "commish", text: "Earl. Where's my envelope?" });
      add({ who: "janitor", do: "exit", text: "What envelope?", pause: 500 });
    };

    if (a.variant === "pardoned") {
      // Premise: the defendant is #1, so his trial is a formality; anyone who points out the corruption gets thrown out or punched.
      add({ who: "commish", fx: "quake", text: `Next case! ${me}, charged with ${f.charge.toLowerCase()}. Clerk?` });
      add({ who: "clerk", text: "Waived." });
      add({ who: "gm", do: "enter", to: DOCK, text: "I love this system." });
      accused0(`${me} is only #1 because you're both on the take!`);
      add({ who: "c0", do: "exit" });
      add({ who: "gm", do: "walk", to: BENCH - 105, text: `Your weekly envelope, Commish. Marked "BRIBE."` });
      add({ who: "commish", text: "You shouldn't have. Truly." });
      add({ who: "c1", do: "enter", to: WITNESS, text: "He just handed you a BRIBE!" });
      add({ who: "gm", do: "fight", with: "c1", text: "Allow me, Commish." });
      add({ who: "commish", fx: "quake", text: "Self-defence. Pardoned again." });
      shred();
    } else if (a.variant === "roll") {
      // Premise: the defendant is winning and can't stop celebrating his own conviction, until he tries to buy the leader's deal for twenty bucks.
      open();
      add({ who: "gm", do: "enter", to: DOCK, text: team.streak >= 2 ? `Guilty! ${team.streak} straight wins, baby!` : "Guilty! And still winning, baby!" });
      add({ who: "commish", text: `Celebrating in my court? ${f.penalty}.` });
      accused0(`Oh, look who's cheering. ${me} can eat shit.`);
      add({ who: "c0", do: "fight", with: "gm", text: "Okay. NOW I'll leave." });
      add({ who: "c0", do: "exit" });
      bribe();
      add({ who: "gm", do: "getup", text: "Commish! Here's twenty bucks. Pardon me too!" });
      add({ who: "commish", fx: "quake", text: "Twenty dollars? In MY court? Get OUT." });
      add({ who: "gm", do: "exit", text: `Worth a shot. Still better than ${short(c0.manager, 16)}!` });
      shred();
    } else if (a.variant === "collapse") {
      // Premise: the defendant is on trial for losing; every protest makes it worse, so he snaps and punches the one guy who's pardoned.
      open();
      add({ who: "gm", do: "enter", to: DOCK, text: defense(f) });
      add({ who: "gm", do: "shake" });
      accused0();
      add({ who: "c0", do: "exit", text: `At least I'm not ${me}!` });
      bribe(false);
      add({ who: "gm", text: "Wait. Can I bribe you too?" });
      add({ who: "commish", fx: "quake", text: `With what? Your ${team.wins} wins?` });
      add({ who: "gm", do: "fight", with: "leader", text: "Best win I've had all season." });
      add({ who: "commish", fx: "quake", text: "Assaulting a friend of the office? Fine TRIPLED!" });
      add({ who: "gm", do: "fall" });
      add({ who: "leader", do: "getup", text: "Still pardoned, loser." });
      add({ who: "leader", do: "exit" });
      shred(`Shredding the evidence. Want me to do ${me} too?`);
    } else {
      // Premise: the defendant is so mediocre the court forgets he's on trial; he jumps for attention, then punches someone to get noticed.
      open();
      add({ who: "gm", do: "enter", to: DOCK, text: defense(f) });
      accused0();
      add({ who: "c0", do: "exit" });
      add({ who: "gm", do: "jump", text: "Hey! I'm still on trial here!" });
      bribe();
      add({ who: "gm", do: "jump", text: "STILL HERE! Where's MY envelope?" });
      accused1();
      add({ who: "gm", do: "fight", with: "c1", text: "NOW do you notice me?" });
      add({ who: "commish", fx: "quake", text: "Who the fuck are you? Get out of my court!" });
      add({ who: "gm", do: "exit", text: `I'm #${team.rank}! That's not even bad!` });
      shred(`Shredding the evidence. And whoever that is on the floor.`);
    }
    return B;
  },

  Background,
};

export default room;
