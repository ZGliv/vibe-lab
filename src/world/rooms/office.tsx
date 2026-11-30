import { cast, gmLook, playerLook } from "../Character";
import type { Beat, NpcSpec, Player, RoomCtx, RoomDef, Story, Team } from "../types";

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
  "Bailiff Tank sets your lineup",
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
/** Ends a sentence after a name without doubling a trailing period ("Michael Penix Jr."). */
const stop = (s: string) => (s.endsWith(".") ? s : `${s}.`);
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

/** A manager's defence, in their own words, against a specific charge. Numbers come from the charged team. */
function defense(f: Fine): string {
  const t = f.team;
  const n = Math.abs(t.streak);
  const p = f.player;
  const lines: Record<Code, string> = {
    lose5: `${n} straight losses isn't a crime, Your Honor. It's a commitment.`,
    lose3: `${n} straight losses isn't a crime, Your Honor. It's a commitment.`,
    quickcut: `I gave ${p} a chance! A short one! Shorter than this fucking hearing!`,
    moves: `${t.moves} moves in a week isn't abuse. It's cardio, you corrupt fuck.`,
    lowpts: "Fewest points? Somebody has to hold the floor up. I'm a team player.",
    noname: "My name IS the team name. It's called branding, dumbass.",
    luck: "It's not luck, it's skill. Don't look at my points. Stop looking at my points.",
    unlucky: "I score, I lose anyway, and I'M the one fined? Fine the fucking schedule!",
    abandon: `Dropped ${p}, signed nobody. Sometimes the best move is pure spite.`,
    trade: "That trade was a masterpiece. Do not, under any circumstances, ask the other guy.",
    idle: "Zero moves is a move. It's the move of a man who quit quietly.",
    celebrate: `Fined for ${n} straight wins? Fine me twice. I'll celebrate that too.`,
    none: "I haven't even DONE anything!",
  };
  return lines[f.code];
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
  // The manager dragged in to be charged: one of the four most-fined, rotated by the followed team so
  // different managers take the beating in different cases.
  const pool = data.teams
    .filter((t) => t.rosterId !== team.rosterId && t.rosterId !== leader.rosterId)
    .sort((a, b) => score(b) - score(a) || a.streak - b.streak || b.rank - a.rank)
    .slice(0, 4);
  const accused = pool.length ? [pool[team.rosterId % pool.length]] : [];
  const mine = finesOf(team);
  // The accused manager gets a different kind of charge from the defendant's, so the hearing never repeats.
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
const BENCH = 690; // the Commissioner, in front of his desk
const WITNESS = 790; // where the leader stands to hand over his envelope
const CLERK = 885;
const BAILIFF = 1150; // in front of the shredder, clear of the fine slip
const STAND = 330; // the followed team's own benched player testifies here
const NEAR = BENCH - 110; // the defendant's spot when he walks up to the bench
// Walk-ons from Main Street stop here. A fight knocks the loser 50 units away from the attacker and he lies
// flat toward whoever he last faced, so every brawl is staged on this side of the dock, clear of the Commissioner.
const LEFT = 240;

const ORD = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"];
const ordinal = (n: number) => ORD[n - 1] ?? `#${n}`;

/** The followed team's benched player who testifies against his own manager, and the starter he lost his job to. */
function witnesses(team: Team): { bench?: Player; starter?: Player } {
  const real = team.players.filter((p) => p.pos !== "DEF");
  // Only a real non-starter can complain about being benched; no bench, no witness.
  const bench = real.find((p) => !p.starter);
  if (!bench) return {};
  const others = real.filter((p) => p.starter);
  const starter = others.find((p) => p.pos === bench.pos) ?? others[0];
  return { bench, starter };
}

/** Everything the scene and the tappable lines need, as display strings. */
function cues(ctx: RoomCtx) {
  const { data, team } = ctx;
  const a = analyze(ctx);
  const f = a.mine[0];
  const c0 = a.accused[0];
  const { bench, starter } = witnesses(team);
  // A bottom-three manager to sneer at, rotated so it isn't the same guy in every case.
  const bottom = [...data.teams].filter((t) => t.rosterId !== team.rosterId).sort((x, y) => y.rank - x.rank).slice(0, 3);
  const worstTeam = bottom[team.rosterId % bottom.length];
  const charge = f.charge.toLowerCase();
  const n = data.teams.length;
  return {
    a,
    f,
    c0,
    bench,
    starter,
    manager: short(team.manager, 16),
    leader: short(a.leader.manager, 16),
    c0name: short(c0.manager, 16),
    worst: short(worstTeam.manager, 16),
    charge,
    Charge: charge.charAt(0).toUpperCase() + charge.slice(1),
    defense: defense(f),
    c0defense: defense(a.charge(c0)),
    streak: Math.abs(team.streak),
    /** A winning record on a losing skid: not a bottom-feeder, so the bottom-feeder jokes don't apply. */
    slump: team.wins > team.losses,
    /** Ranks that really are in the middle of the board. */
    middle: team.rank <= Math.ceil((n * 2) / 3),
  };
}

type Lines = Record<"commish" | "clerk" | "bailiff" | "gm" | "c0" | "leader" | "witness", string[]>;

function tappable(ctx: RoomCtx): Lines {
  const { team } = ctx;
  const q = cues(ctx);
  const { manager: me, leader: L } = q;
  const st = q.starter?.name;
  switch (q.a.variant) {
    case "pardoned":
      return {
        commish: [`I've reviewed ${me}'s file. It's perfect. I wrote it.`, "Integrity is when the right guy wins. I decide who's right.", "Bailiff Tank is my appeals process."],
        clerk: ["Form 27B, Request to Stop Losing. Pre-denied.", "I have a stamp that says WAIVED. It's worn smooth.", "Nine years as clerk. Nobody's asked my name. It's Dennis."],
        bailiff: ["Objection?", "I don't read the charges. I read the room.", "Floor's free. Lie down whenever."],
        gm: [`${q.Charge}? Waived. Everything I do is waived.`, "I don't get fined. I get thanked.", `Somebody tell ${q.worst} the snack table is for winners.`],
        c0: [q.c0defense, `This court is ${me}'s fucking timeshare.`, "It said BRIBE. On the envelope. In marker."],
        leader: [],
        witness: ["I'm not mad I'm benched. I'm mad he's smug about it.", "First-place bench. Still a fucking bench.", "Start me or trade me, you first-place coward."],
      };
    case "roll":
      return {
        commish: ["Winning is legal. Enjoying it is a fine.", "An envelope marked BRIBE is a gift. A twenty is a tip. I don't take tips.", "I'm not corrupt. I'm on a payment plan."],
        clerk: ["Joy is a misdemeanor here. I don't make the rules. I laminate them.", "Please stop cheering at me.", "I'm out of pens. I'm using a crayon."],
        bailiff: ["Guilty people don't usually cheer.", "He's smiling. It's unsettling.", "Next."],
        gm: [`Fine me all you want. I'm coming for ${L}.`, `Still better than ${q.c0name}, and that's on the record.`, "Twenty bucks is a LOT for a pardon, actually."],
        c0: [q.c0defense, `${me} wins a few games and suddenly he's a fucking TED talk.`, "One punch. That's all I wanted. I'm at peace."],
        leader: ["It says BRIBE right on it. That's called transparency.", `Keep chasing, ${me}. I'll wave from up here.`, `Twenty bucks? That's adorable, ${me}.`],
        witness: ["Lucky charm. He calls me a lucky charm. I'm a football player.", "He's winning without me. Do you know what that does to a man?", "I punched my own manager. Best thing I've done from the bench all year."],
      };
    case "collapse":
      return {
        commish: [
          q.slump ? `${me}, ${q.streak} straight losses. Your file used to be a Post-it.` : `${me}, your file is thicker than your bench.`,
          "Fainting in court? Somebody fine the body.",
          "Losing is a crime in this office. Winning is a donation.",
        ],
        clerk: ["I fine the floor every time somebody lands on it. It's very behind.", "I've filed his appeal under 'Lol.'", `I stamp ${me}'s fines in batches of ten.`],
        bailiff: ["He fainted on his own. I want credit anyway.", "Floor's comfy, I'm told.", "Out."],
        gm: [q.defense, `Why has ${L} never paid a single fine? THINK about it.`, "My own player testified against me. In my own building."],
        c0: ["Dibs on his waiver priority. I'm serious. Write it down.", `At least I'm not ${me}. God, that feels good out loud.`, `This is a kangaroo court and ${L} is the kangaroo.`],
        leader: [],
        witness: ["Saving me for the funeral. Thanks, coach.", "Put me in or put me on waivers, coward.", `${L}, if you're hearing this, my bags are packed.`],
      };
    default:
      return {
        commish: ["Who? No, seriously, who?", "I fine the top and the bottom. The middle I just ignore.", `${L} has a parking spot. ${me} has a parking ticket.`],
        clerk: ["We file him under 'Eh.'", `Is there ${/^[aeiou]/i.test(me) ? "an" : "a"} ${me} here? Says he's on the board.`, "I'll stamp you, but I won't remember you."],
        bailiff: ["Didn't see you there.", "Still didn't.", "Next."],
        gm: [q.defense, q.middle ? `I'm #${team.rank}! That's not even bad!` : `I'm not even last! Write THAT down!`, `${q.worst} gets roasted, ${L} gets pardoned, and I get NOTHING!`],
        c0: [],
        leader: [`Sorry, which one is ${me}?`, "Zero fines. The Commish just likes me. Ask him.", "Who let the intern in?"],
        witness: [
          "My manager? Pretty sure he's a push notification.",
          st ? `Benched for ${st}. By text. By a stranger.` : "Benched. By text. By a stranger.",
          "Wait, that was him? Huh.",
        ],
      };
  }
}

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
    const q = cues(ctx);
    const { a } = q;
    const v = a.variant;
    const lines = tappable(ctx);
    const list: NpcSpec[] = [
      { id: "commish", name: "The Commissioner", look: cast("commish"), x: BENCH, scale: 1.05, facing: -1, mood: "smug", behavior: "idle", voice: "commish", lines: lines.commish },
      { id: "clerk", name: "Clerk Dennis", look: cast("kevin"), x: CLERK, facing: -1, mood: "neutral", behavior: "idle", voice: "kevin", lines: lines.clerk },
      { id: "bailiff", name: "Bailiff Tank", look: cast("security"), x: BAILIFF, facing: -1, mood: "neutral", behavior: "idle", voice: "coach", lines: lines.bailiff },
      {
        id: "gm",
        name: team.manager,
        look: gmLook(team),
        x: DOCK,
        facing: 1,
        // Marched in at the start of every loop, since the scene ends with him moved or flattened.
        offstage: true,
        mood: v === "collapse" ? "panic" : v === "meh" ? "angry" : "smug",
        behavior: "idle",
        voice: "gm",
        lines: lines.gm,
      },
    ];
    // Only the people the scene actually uses: the accused manager in three cases, the leader in two.
    if (v !== "meh")
      list.push({
        id: "c0",
        name: q.c0.manager,
        look: gmLook(q.c0),
        x: LEFT,
        facing: 1,
        offstage: true,
        mood: q.c0.streak < 0 ? "angry" : "neutral",
        behavior: "idle",
        voice: "gm",
        lines: lines.c0,
      });
    if (q.bench)
      list.push({
        id: "witness",
        name: q.bench.name,
        look: playerLook(q.bench, team),
        x: STAND,
        facing: 1,
        offstage: true,
        mood: "angry",
        behavior: "idle",
        voice: "player",
        lines: lines.witness,
      });
    if (v === "roll" || v === "meh")
      list.push({
        id: "leader",
        name: a.leader.manager,
        look: gmLook(a.leader),
        x: v === "roll" ? WITNESS : LEFT,
        facing: v === "roll" ? -1 : 1,
        offstage: true,
        mood: "smug",
        behavior: "idle",
        voice: "gm",
        lines: lines.leader,
      });
    return list;
  },

  // The court never adjourns: every loop ends on a button that rolls straight into "Next case."
  script: (ctx) => {
    const { team } = ctx;
    const q = cues(ctx);
    const me = q.manager;
    const B: Beat[] = [];
    const add = (b: Beat) => B.push(b);
    const bp = q.bench?.name;
    const st = q.starter?.name;

    add({ who: "commish", fx: "quake", text: `Next case. ${me}, charged with ${q.charge}.` });

    if (q.a.variant === "pardoned") {
      // Premise: he's #1, so the court works for him. He pleads guilty and still walks, his own benched player
      // gets nowhere, he hands over an envelope marked BRIBE in plain sight, and the guy who points at it gets flattened.
      add({ who: "gm", do: "enter", to: DOCK, text: "Guilty. Pardon me. Let's go, I've got a parade at noon." });
      add({ who: "clerk", text: "Sir, he just said guilty." });
      add({ who: "commish", text: `He's in first place, Dennis. Write down "innocent" and spell it nicely.` });
      if (bp) {
        add({ who: "witness", do: "enter", to: STAND, text: st ? `He benched me for ${st}. In first place. He didn't even need to.` : "He benched me. In first place. He didn't even need to." });
        add({ who: "gm", text: `I didn't need to, ${bp}. I wanted to.` });
        add({ who: "witness", do: "exit", text: "Fuck this court. And fuck first place." });
      }
      add({ who: "c0", do: "enter", to: LEFT, text: `${me} hasn't paid one fine all year! You two are on the take!` });
      add({ who: "gm", do: "walk", to: NEAR, text: `Commish, an envelope. I wrote "BRIBE" on it so it's legal.` });
      add({ who: "commish", do: "spin", text: "Dismissed! Pardoned! Knighted! Dennis, get this man a cape!" });
      add({ who: "c0", do: "jump", text: "He just HANDED you an envelope that says BRIBE!" });
      add({ who: "commish", text: "Bailiff, did you see an envelope?" });
      add({ who: "bailiff", do: "fight", with: "c0", text: "No." });
      add({ who: "gm", do: "cheer", text: "I fucking love this system.", pause: 600 });
    } else if (q.a.variant === "roll") {
      // Premise: he's winning and can't stop celebrating his own conviction. Dennis logs every cheer as a new
      // count, in pen. He gets decked and keeps smiling on the floor, and Dennis runs out of pens.
      let count = 2;
      const nth = () => ["second", "Third", "Fourth"][count++ - 2];
      add({ who: "gm", do: "enter", to: DOCK, text: team.streak >= 2 ? `Guilty! ${q.streak} straight, baby! Charge me with more shit!` : "Guilty! And still winning, baby! Charge me with more shit!" });
      add({ who: "gm", do: "cheer" });
      add({ who: "clerk", text: `The cheering is a ${nth()} offense. I'm writing it in pen.` });
      if (bp) {
        add({ who: "witness", do: "enter", to: STAND, text: `I'm ${stop(bp)} He's winning without me and won't shut the fuck up about it.` });
        add({ who: "gm", text: `You're my lucky charm, ${bp}. Lucky charms sit the fuck down.` });
        add({ who: "witness", do: "fight", with: "gm", text: "Charm THIS." });
        add({ who: "witness", do: "exit" });
        add({ who: "clerk", text: `He's smiling down there. ${nth()} offense. I'll need a second pen.` });
      }
      add({ who: "leader", do: "enter", to: WITNESS, text: "Commish. Your envelope. I wrote BRIBE on it so you don't lose it." });
      add({ who: "gm", do: "getup", text: "Commish! Here's twenty bucks. Same package." });
      add({ who: "commish", fx: "quake", text: "He brought an envelope. You brought a fucking tip." });
      add({ who: "leader", do: "exit" });
      add({ who: "c0", do: "enter", to: LEFT, text: `Oh good, ${me}'s happy. I fucking hate it.` });
      // He turns and cheers right at him, so he lands facing the door, clear of the bench.
      add({ who: "gm", do: "cheer" });
      add({ who: "c0", do: "fight", with: "gm", text: "Okay. NOW I'm happy." });
      add({ who: "clerk", text: `Still smiling. ${nth()} offense. I'm out of pens.`, pause: 600 });
    } else if (q.a.variant === "collapse") {
      // Premise: he's on trial for losing and every protest doubles the fine. His own player testifies against
      // him, he faints, a rival calls dibs on the body, he swings his way to a "win" and the fines hit the floor.
      const L = team.losses;
      add({ who: "gm", do: "enter", to: DOCK, text: q.defense });
      add({ who: "commish", text: "Arguing with the court. Fine doubled." });
      add({ who: "gm", do: "shake", text: "That's not even a real—" });
      add({ who: "commish", fx: "quake", text: "Interrupting. Doubled again." });
      if (bp) {
        add({
          who: "witness",
          do: "enter",
          to: STAND,
          text: team.streak <= -3 ? `I'm ${stop(bp)} He's lost ${q.streak} straight and STILL benches me.` : `I'm ${stop(bp)} He's ${ordinal(team.rank)} and STILL benches me.`,
        });
        add({ who: "gm", text: `I'm SAVING you, ${bp}! For a big game!` });
        add({ who: "witness", do: "exit", text: `Saving me for what, loss number ${L + 1}?` });
      }
      add({ who: "gm", do: "fall", pause: 800 });
      add({ who: "c0", do: "enter", to: LEFT, text: `Is ${me} dead? Dibs on his waiver priority.` });
      add({ who: "gm", do: "getup", text: "Commish, wait. What if I bribed you?" });
      add({
        who: "commish",
        text: q.slump
          ? `With what? Your ${team.wins} wins are in escrow.`
          : team.wins === 0
            ? "With what? You haven't won a fucking thing."
            : team.wins === 1
              ? "With what, your one win?"
              : `With what, your ${team.wins} wins?`,
      });
      add({
        who: "gm",
        do: "fight",
        with: "c0",
        text: team.streak <= -3 ? `First W in ${q.streak} games.` : team.streak > 0 ? `That's ${team.streak + 1} straight! Write it DOWN!` : "Finally. A W.",
      });
      add({ who: "commish", fx: "quake", text: "Fine him. Fine the body. Fine the fucking floor.", pause: 600 });
    } else {
      // Premise: he's so forgettable that nobody can see him: not the clerk, not his own player. The leader strolls in
      // and gets a hero's welcome for nothing. He punches the leader to get noticed, and the bailiff doesn't see him either.
      add({ who: "gm", do: "enter", to: DOCK, text: q.defense });
      add({ who: "clerk", text: "And you are?" });
      add({ who: "gm", text: `${me}! I'm right there on the board!` });
      add({
        who: "clerk",
        text: q.middle ? "The middle of the board, sir. Nobody reads the fucking middle." : `${ordinal(team.rank).replace(/^./, (c) => c.toUpperCase())}, sir. Nobody reads ${ordinal(team.rank)} either.`,
      });
      if (bp) {
        add({ who: "witness", do: "enter", to: STAND, text: st ? `Here to testify against my manager. Never met him. He benches me for ${st} by app.` : "Here to testify against my manager. Never met him. He benches me by app." });
        add({ who: "gm", do: "jump", text: `It's ME, ${bp}! I'm RIGHT HERE!` });
        add({ who: "witness", do: "exit", text: "Weird guy." });
      }
      add({ who: "leader", do: "enter", to: LEFT });
      add({ who: "commish", do: "cheer", text: `${q.leader}! My guy! Whatever it is, you're pardoned!` });
      add({ who: "gm", do: "fight", with: "leader", text: "NOW do you fucking see me?" });
      add({ who: "commish", fx: "quake", text: "Who the fuck are you? Bailiff!" });
      add({ who: "bailiff", do: "fight", with: "gm", text: "Sorry, man. Didn't see you there." });
      add({ who: "clerk", text: `Assault by an unidentified man. I'll write "some guy."`, pause: 600 });
    }
    return B;
  },

  Background,
};

export default room;
