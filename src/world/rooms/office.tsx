import { cast, gmLook } from "../Character";
import type { NpcSpec, RoomCtx, RoomDef, Story, Team } from "../types";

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
  "Waiver priority set to 'never'",
  "$1,200 payable to the Commish personally",
  "Lifetime ban from the snack table",
  "Must address the Commish as 'Your Excellency'",
  "One notarized apology, in cursive",
  "The Commish picks your kicker",
  "Two weeks of group-chat silence",
  "Confiscation of all remaining optimism",
  "$9,000 or one really good sandwich",
  "40 hours dusting the trophy case",
  "Forfeits the next 3 coin tosses",
  "$500 per loss, retroactively",
  "Lineup set by the janitor for a week",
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
    out.push({ code: "lose5", charge: "Conduct detrimental to the concept of winning", detail: `${-t.streak} straight losses` });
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

const RULINGS: ((f: Fine, extra: string) => string)[] = [
  (f) => `Overruled. And for that tone: ${f.penalty}. Twice.`,
  (f) => `The office has reviewed the tape. The tape is also fined. ${f.penalty}.`,
  (f, x) => `Compelling. Denied. ${f.penalty}. Plus: ${x}.`,
  (f) => `Appeal noted. Appeal shredded. ${f.penalty}.`,
  (f) => `Sustained! ...Kidding. ${f.penalty}. Pay the clerk.`,
];

function ruling(f: Fine, i: number) {
  if (f.code === "none") return `Exactly. Nothing. Highly suspicious. ${f.penalty}.`;
  const extra = PENALTIES[(f.team.rosterId * 11 + i * 4 + 3) % PENALTIES.length];
  return RULINGS[i % RULINGS.length](f, extra);
}

/* ------------------------------------------------------------------ */
/* Who is in the room                                                  */
/* ------------------------------------------------------------------ */

function analyze(ctx: RoomCtx) {
  const { data, team } = ctx;
  const sorted = [...data.teams].sort((a, b) => a.rank - b.rank);
  const leader = sorted[0];
  const last = sorted[sorted.length - 1];
  const fines = new Map(data.teams.map((t) => [t.rosterId, finesFor(t, ctx)]));
  const finesOf = (t: Team) => fines.get(t.rosterId) ?? [];
  const isLeader = team.rosterId === leader.rosterId;
  /** The man the Commissioner is fond of. If you ARE him, the runner-up shows up to complain instead. */
  const favored = isLeader ? sorted[1] : leader;
  const live = (t: Team) => finesOf(t).filter((f) => !f.waived && f.code !== "none");
  const complainers = data.teams
    .filter((t) => t.rosterId !== team.rosterId && t.rosterId !== favored.rosterId && t.rosterId !== leader.rosterId)
    .sort((a, b) => live(b).reduce((s, f) => s + f.weight, 0) - live(a).reduce((s, f) => s + f.weight, 0) || a.streak - b.streak || b.rank - a.rank)
    .slice(0, 3);
  const mostMoves = [...data.teams].sort((a, b) => b.moves - a.moves || a.rank - b.rank)[0];
  const totalFines = data.teams.reduce((s, t) => s + live(t).length, 0);
  const losing = data.teams.filter((t) => t.streak < 0).length;
  const stance: "pardoned" | "gloat" | "appeal" = isLeader ? "pardoned" : team.rank <= 3 || team.streak >= 3 ? "gloat" : "appeal";
  const mine = finesOf(team);
  const myStories = teamStories(data, team);
  // Each person in line gets read a different kind of charge, so the hearing does not repeat itself.
  const used = new Set(mine.slice(0, 2).map((f) => f.code));
  const featured = new Map<number, Fine>();
  for (const c of complainers) {
    const list = finesOf(c);
    const pick = list.find((f) => !used.has(f.code)) ?? list[0];
    used.add(pick.code);
    featured.set(c.rosterId, pick);
  }
  const charge = (t: Team) => featured.get(t.rosterId) ?? finesOf(t)[0];
  return { sorted, leader, last, fines, finesOf, charge, isLeader, favored, complainers, mostMoves, totalFines, losing, stance, mine, myStories };
}

type A = ReturnType<typeof analyze>;

function gmLines(ctx: RoomCtx, a: A): string[] {
  const t = ctx.team;
  const f = a.mine[0];
  const latest = a.myStories[0];
  const touched = latest ? latest.added[0] ?? latest.dropped[0] : undefined;
  const moveLine =
    t.moves >= 4
      ? `${t.moves} moves in a week and the only one they fine is me? Everyone else is just lazy.`
      : t.moves === 0
        ? "I made zero moves this week. You can't fine a man for doing nothing. ...You can? Fuck."
        : `${t.moves} move${t.moves === 1 ? "" : "s"} this week. That's called restraint, look it up.`;
  if (a.stance === "pardoned")
    return [
      `I'm ${rec(t)} and #1. I'm not here for a hearing, I'm here for the free coffee.`,
      `${f.charge}? Waived. Everything I do is waived. It's a lifestyle.`,
      `${a.last.manager}, the line for crying is over there. You know the way.`,
      "The Commish and I have an understanding. The understanding is I win.",
      moveLine,
      touched ? `Yeah, I did the ${touched} thing. Fine me. Oh wait, you can't.` : "Paperwork? I've never filled out paperwork in my life.",
    ];
  if (a.stance === "gloat")
    return [
      `I'm ${rec(t)} and #${t.rank}. I'm not here to appeal, I'm here to watch losers appeal.`,
      `${f.charge}. Fine me. I'll pay it in wins.`,
      `Hey ${a.complainers[0]?.manager ?? a.last.manager}, nice spot in line. Suits you.`,
      `${a.leader.manager} gets a chair and I get a fine? I'm #${t.rank}, I deserve at least a stool.`,
      moveLine,
      t.streak >= 2 ? `${t.streak} straight wins. Write THAT on your little slip.` : `I could be #1 if ${a.leader.manager} wasn't sleeping in this office.`,
    ];
  return [
    `I'm here to appeal. ${f.charge}. It's bullshit and I brought a PowerPoint.`,
    `I'm ${rec(t)}. You think I don't know? The standings are RIGHT THERE on the wall.`,
    t.streak < 0 ? `${-t.streak} straight losses isn't a crime. It should be, but it isn't.` : `I'm #${t.rank}. That's not a fineable offence, it's a cry for help.`,
    defense(f),
    moveLine,
    touched ? `About ${touched}: yes, that was me. It made sense at 2am.` : "No recent moves, no recent crimes. Explain the slip, Commish.",
    `Why has ${a.leader.manager} never paid a single fine? Because they're best friends, that's why.`,
  ];
}

function complainerLines(c: Team, a: A): string[] {
  const f = a.charge(c);
  const weeks = -c.streak;
  return [
    `I'm here about the "${f.charge.toLowerCase()}" thing. ${defense(f)}`,
    c.streak < 0
      ? `I've been in this line ${weeks} week${weeks === 1 ? "" : "s"}. Same length as my losing streak. Not a coincidence.`
      : c.streak > 0
        ? `${c.streak}-game win streak and I STILL have to take a number?`
        : "I've been in this line since kickoff.",
    `Why does ${a.favored.manager} get a chair? I don't even get a number.`,
    `${rec(c)}, #${c.rank} in the league, #1 in this fucking line.`,
    `This is a kangaroo court and ${a.leader.manager} is the kangaroo.`,
    c.moves >= 4
      ? `${c.moves} moves this week and every single one was a cry for help.`
      : c.moves === 0
        ? "Zero moves this week. I'm saving all my energy for this line."
        : `${c.moves} move${c.moves === 1 ? "" : "s"} this week. Hardly a crime spree.`,
  ];
}

/* ------------------------------------------------------------------ */
/* Overlays                                                            */
/* ------------------------------------------------------------------ */

const BEBAS = { fontFamily: "var(--font-bebas), Impact, sans-serif" };
const INK = "#0f172a";
const GOLD = "#e3b94a";

function wrap(s: string, n: number, max = 3): string[] {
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

function Standings({ data, team }: RoomCtx) {
  const sorted = [...data.teams].sort((a, b) => a.rank - b.rank);
  const x0 = 156;
  const y0 = 63;
  const w = 266;
  const rowH = 163 / (sorted.length + 1);
  return (
    <g style={BEBAS}>
      <text x={222} y={56} textAnchor="middle" fontSize={15} fill={GOLD} stroke={INK} strokeWidth={0.6} letterSpacing={1}>
        STANDINGS
      </text>
      <text x={352} y={56} textAnchor="middle" fontSize={15} fill={GOLD} stroke={INK} strokeWidth={0.6} letterSpacing={1}>
        WEEK {data.week}
      </text>
      <rect x={x0} y={y0} width={w} height={rowH * (sorted.length + 1)} fill="#163d26" stroke={GOLD} strokeWidth={1.5} />
      <g fontSize={rowH * 0.78} fill={GOLD}>
        <text x={x0 + 10} y={y0 + rowH * 0.8} textAnchor="middle">#</text>
        <text x={x0 + 22} y={y0 + rowH * 0.8}>TEAM</text>
        <text x={x0 + 196} y={y0 + rowH * 0.8} textAnchor="middle">W-L</text>
        <text x={x0 + 238} y={y0 + rowH * 0.8} textAnchor="middle">PTS</text>
      </g>
      {sorted.map((t, i) => {
        const y = y0 + rowH * (i + 1);
        const me = t.rosterId === team.rosterId;
        const fill = me ? INK : "#f5ecd0";
        return (
          <g key={t.rosterId}>
            {me && (
              <>
                <rect x={x0 + 1} y={y + 0.5} width={w - 2} height={rowH - 1} fill="#facc15" />
                <text x={x0 + w + 3} y={y + rowH * 0.85} fontSize={rowH} fill="#facc15" stroke={INK} strokeWidth={0.6} className="blink">◀</text>
              </>
            )}
            <line x1={x0} x2={x0 + w} y1={y} y2={y} stroke={GOLD} strokeWidth={0.6} opacity={0.7} />
            <g fontSize={rowH * 0.8} fill={fill}>
              <text x={x0 + 10} y={y + rowH * 0.8} textAnchor="middle">{t.rank}</text>
              <text x={x0 + 22} y={y + rowH * 0.8}>
                {short(t.name, 24)}
                {i === 0 ? " ★" : ""}
              </text>
              <text x={x0 + 196} y={y + rowH * 0.8} textAnchor="middle">{rec(t)}</text>
              <text x={x0 + 238} y={y + rowH * 0.8} textAnchor="middle">{pts(t.points)}</text>
            </g>
          </g>
        );
      })}
      {[x0 + 19, x0 + 176, x0 + 216].map((x) => (
        <line key={x} x1={x} x2={x} y1={y0} y2={y0 + rowH * (sorted.length + 1)} stroke={GOLD} strokeWidth={0.6} opacity={0.7} />
      ))}
    </g>
  );
}

const FRAMES_X = [504, 573, 643, 714];

function Portrait({ i, row, t, label, shame }: { i: number; row: 0 | 1; t: Team | null; label: string; shame?: boolean }) {
  const x = FRAMES_X[i] + 8;
  const y = row ? 118 : 29;
  const w = 43;
  const h = 61;
  const id = `office-pf-${row}-${i}`;
  const face = t?.avatar?.replace("/thumbs/", "/");
  return (
    <g>
      {t && (
        <>
          <clipPath id={id}>
            <rect x={x} y={y} width={w} height={h} />
          </clipPath>
          <rect x={x} y={y} width={w} height={h} fill={shame ? "#3f1d1d" : "#1d4a33"} />
          {face ? (
            <image href={face} x={x} y={y + 6} width={w} height={w} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id})`} />
          ) : (
            <text x={x + w / 2} y={y + 40} textAnchor="middle" fontSize={30} fill={GOLD} style={BEBAS}>
              {t.manager.slice(0, 1).toUpperCase()}
            </text>
          )}
          {shame && (
            <g>
              <line x1={x} y1={y} x2={x + w} y2={y + h} stroke="#dc2626" strokeWidth={4} />
              <line x1={x + w} y1={y} x2={x} y2={y + h} stroke="#dc2626" strokeWidth={4} />
              <rect x={x - 4} y={y + h / 2 - 8} width={w + 8} height={14} fill="#dc2626" stroke={INK} strokeWidth={1.2} transform={`rotate(-12 ${x + w / 2} ${y + h / 2})`} />
              <text x={x + w / 2} y={y + h / 2 + 3} textAnchor="middle" fontSize={12} fill="#fff" style={BEBAS} transform={`rotate(-12 ${x + w / 2} ${y + h / 2})`}>
                SHAME
              </text>
            </g>
          )}
        </>
      )}
      <rect x={x - 3} y={y + h + 3} width={w + 6} height={10} rx={1.5} fill={shame ? "#7f1d1d" : "#2a1a0c"} stroke={GOLD} strokeWidth={0.8} />
      <text x={x + w / 2} y={y + h + 11} textAnchor="middle" fontSize={8.5} fill={shame ? "#fff" : GOLD} style={BEBAS}>
        {short(label, 13)}
      </text>
    </g>
  );
}

function Slip({ f, x, y, w, rot, big, mine }: { f: Fine; x: number; y: number; w: number; rot: number; big?: boolean; mine?: boolean }) {
  const charge = wrap(f.charge.toUpperCase(), big ? 30 : 36, big ? 2 : 1);
  const detail = big ? wrap(f.detail, 34, 2) : [];
  const pen = wrap(`PENALTY: ${f.penalty}`, big ? 34 : 40, big ? 2 : 1);
  const lh = big ? 9.5 : 8.2;
  const head = big ? 11 : 8.6;
  const lines = 1 + charge.length + detail.length + pen.length;
  const h = 7 + head + (lines - 1) * lh + 3;
  return (
    <g transform={`rotate(${rot} ${x + w / 2} ${y})`} style={BEBAS}>
      <rect x={x + 2} y={y + 2} width={w} height={h} fill="#000" opacity={0.25} />
      <rect x={x} y={y} width={w} height={h} fill={mine ? "#fffbe6" : "#f4efe2"} stroke={mine ? "#dc2626" : INK} strokeWidth={mine ? 2 : 0.8} />
      <text x={x + 5} y={y + 4 + head} fontSize={head} fill={INK}>
        {short(mine ? `CITATION · ${f.team.manager}` : f.team.manager, big ? 30 : 34)}
      </text>
      {charge.map((l, i) => (
        <text key={`c${i}`} x={x + 5} y={y + 4 + head + lh * (i + 1)} fontSize={lh - 0.8} fill="#1e3a8a">{l}</text>
      ))}
      {detail.map((l, i) => (
        <text key={`d${i}`} x={x + 5} y={y + 4 + head + lh * (charge.length + i + 1)} fontSize={lh - 1.6} fill="#334155">{l}</text>
      ))}
      {pen.map((l, i) => (
        <text key={`p${i}`} x={x + 5} y={y + 4 + head + lh * (charge.length + detail.length + i + 1)} fontSize={lh - 1.2} fill="#b91c1c">{l}</text>
      ))}
      {f.waived && (
        <g transform={`rotate(-14 ${x + w * 0.7} ${y + h / 2})`}>
          <rect x={x + w * 0.42} y={y + h / 2 - 9} width={w * 0.52} height={17} fill="none" stroke="#16a34a" strokeWidth={2} />
          <text x={x + w * 0.68} y={y + h / 2 + 5} textAnchor="middle" fontSize={14} fill="#16a34a">WAIVED</text>
        </g>
      )}
      <circle cx={x + w / 2} cy={y + 2} r={3} fill={mine ? "#dc2626" : "#2563eb"} stroke={INK} strokeWidth={0.8} />
    </g>
  );
}

function FinesBoard(ctx: RoomCtx) {
  const a = analyze(ctx);
  const mine = a.mine.slice(0, 2);
  const others = a.sorted
    .filter((t) => t.rosterId !== ctx.team.rosterId)
    .map((t) => a.finesOf(t)[0])
    .filter((f) => f.code !== "none" || f.waived)
    .sort((x, y) => Number(y.waived) - Number(x.waived) || y.weight - x.weight)
    .slice(0, mine.length > 1 ? 2 : 3);
  // The HUD covers the top ~60 units of the screen, so the header sits low on the board.
  let y = 84;
  const placed: { f: Fine; y: number; big: boolean; mine: boolean }[] = [];
  mine.forEach((f, i) => {
    placed.push({ f, y, big: i === 0, mine: true });
    y += i === 0 ? 66 : 35;
  });
  others.forEach((f) => {
    placed.push({ f, y, big: false, mine: false });
    y += 35;
  });
  return (
    <g>
      <rect x={986} y={32} width={124} height={226} fill="#b98a54" stroke="#5b3a1a" strokeWidth={4} />
      <rect x={986} y={32} width={124} height={226} fill="none" stroke={INK} strokeWidth={1.2} />
      <g className="bobsign">
        <rect x={992} y={60} width={112} height={19} fill="#7f1d1d" stroke={INK} strokeWidth={1.2} />
        <text x={1048} y={74.5} textAnchor="middle" fontSize={14} fill="#fef3c7" style={BEBAS} letterSpacing={0.6}>
          FINES &amp; SANCTIONS
        </text>
      </g>
      {placed.map((p, i) => (
        <Slip key={`${p.f.team.rosterId}-${p.f.code}`} f={p.f} x={991} y={p.y} w={114} rot={[-1.5, 1.2, -0.8, 1.6, -1.1][i % 5]} big={p.big} mine={p.mine} />
      ))}
    </g>
  );
}

function Background(ctx: RoomCtx) {
  const { data, team } = ctx;
  const a = analyze(ctx);
  const top = a.sorted.slice(0, 3);
  const wanted = a.sorted
    .slice(3, -1)
    .filter((t) => t.rosterId !== team.rosterId)
    .sort((x, y) => a.finesOf(y).reduce((s, f) => s + f.weight, 0) - a.finesOf(x).reduce((s, f) => s + f.weight, 0))
    .slice(0, 2);
  const followedFramed = top.some((t) => t.rosterId === team.rosterId) || a.last.rosterId === team.rosterId;
  return (
    <>
      <image href="/art/office.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />
      <Standings {...ctx} />

      {/* Portrait wall: the top three, the Commissioner's self-portrait, the most wanted and the shame frame. */}
      {top.map((t, i) => (
        <Portrait key={t.rosterId} i={i} row={0} t={t} label={`#${i + 1} ${t.manager}`} />
      ))}
      <Portrait i={3} row={0} t={null} label="COMMISH 4 LIFE" />
      {followedFramed ? (
        <Portrait i={0} row={1} t={a.sorted[3]} label={`WANTED ${a.sorted[3].manager}`} />
      ) : (
        <Portrait i={0} row={1} t={team} label={`DEFENDANT`} />
      )}
      {wanted.map((t, i) => (
        <Portrait key={t.rosterId} i={i + 1} row={1} t={t} label={`WANTED ${t.manager}`} />
      ))}
      <Portrait i={3} row={1} t={a.last} label={a.last.manager} shame />

      {/* Trophy case reservation tag */}
      <g style={BEBAS} className="bob">
        <rect x={866} y={113} width={78} height={22} rx={2} fill="#fef3c7" stroke={INK} strokeWidth={1.2} />
        <text x={905} y={122} textAnchor="middle" fontSize={8} fill="#7f1d1d">RESERVED FOR</text>
        <text x={905} y={131.5} textAnchor="middle" fontSize={9} fill={INK}>{short(a.leader.name, 18)}</text>
      </g>

      <FinesBoard {...ctx} />

      {/* Complaints window: permanently shut */}
      <g style={BEBAS}>
        <rect x={1136} y={128} width={72} height={58} fill="#fef3c7" stroke={INK} strokeWidth={1.5} transform="rotate(3 1172 157)" />
        <g transform="rotate(3 1172 157)">
          <text x={1172} y={143} textAnchor="middle" fontSize={10} fill={INK}>COMPLAINTS</text>
          <text x={1172} y={160} textAnchor="middle" fontSize={18} fill="#dc2626">CLOSED</text>
          <text x={1172} y={171} textAnchor="middle" fontSize={7.5} fill={INK}>{a.losing} FILED THIS WEEK</text>
          <text x={1172} y={180} textAnchor="middle" fontSize={7.5} fill={INK}>0 READ · SEE SHREDDER ↓</text>
        </g>
      </g>

      {/* Today's appeal, half eaten by the shredder */}
      <g className="bob">
        <rect x={1152} y={262} width={44} height={20} fill="#fff" stroke={INK} strokeWidth={1} transform="rotate(-6 1174 272)" />
        <text x={1174} y={270} textAnchor="middle" fontSize={6.5} fill="#b91c1c" style={BEBAS} transform="rotate(-6 1174 272)">APPEAL</text>
        <text x={1174} y={278} textAnchor="middle" fontSize={6} fill={INK} style={BEBAS} transform="rotate(-6 1174 272)">{short(team.manager, 14)}</text>
      </g>

      <text x={630} y={523} textAnchor="middle" fontSize={11} fill="#7c5a3a" opacity={0.55} style={BEBAS} letterSpacing={2}>
        {data.league.toUpperCase()} · OFFICE OF THE COMMISSIONER · {a.totalFines} OPEN VIOLATIONS
      </text>
    </>
  );
}

/** Queue stanchions and the take-a-number sign, drawn in front of the people waiting. */
function Foreground(ctx: RoomCtx) {
  const a = analyze(ctx);
  const posts = [135, 232, 328, 424];
  return (
    <g>
      {posts.slice(0, -1).map((x, i) => (
        <path key={x} d={`M ${x} 432 Q ${(x + posts[i + 1]) / 2} 452 ${posts[i + 1]} 432`} fill="none" stroke="#991b1b" strokeWidth={4} />
      ))}
      {posts.map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={492} rx={13} ry={4} fill="#a16207" stroke={INK} strokeWidth={1.2} />
          <rect x={x - 2.5} y={430} width={5} height={62} fill="#ca8a04" stroke={INK} strokeWidth={1.2} />
          <circle cx={x} cy={429} r={5} fill="#facc15" stroke={INK} strokeWidth={1.2} />
        </g>
      ))}
      <g style={BEBAS} className="bobsign">
        <rect x={84} y={360} width={92} height={46} rx={3} fill="#111827" stroke={INK} strokeWidth={1.5} />
        <text x={130} y={373} textAnchor="middle" fontSize={8.5} fill="#fde68a">NOW SERVING</text>
        <text x={130} y={389} textAnchor="middle" fontSize={13} fill="#f87171" className="blink">#1</text>
        <text x={130} y={400} textAnchor="middle" fontSize={8} fill="#fde68a">{short(a.leader.manager, 18).toUpperCase()}</text>
        <line x1={130} y1={406} x2={130} y2={430} stroke={INK} strokeWidth={2} />
      </g>
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Room                                                                */
/* ------------------------------------------------------------------ */

const room: RoomDef = {
  id: "office",
  name: "League Office",
  width: 1260,
  floorY: 475,
  spawnX: 455,
  // Slightly smaller cast so heads clear the standings board and portrait wall.
  charScale: 0.85,
  doors: [{ x: 58, to: "hub", label: "Main Street" }],

  blurb: (ctx) => {
    const a = analyze(ctx);
    const f = a.mine[0];
    if (a.stance === "pardoned") return `${ctx.team.manager} is #1, so every charge is waived. ${a.complainers.length} managers are in line about it.`;
    return `Hearing in progress: ${ctx.team.manager} charged with "${f.charge.toLowerCase()}". ${a.totalFines} open violations league-wide.`;
  },

  npcs: (ctx) => {
    const { team, data } = ctx;
    const a = analyze(ctx);
    const f = a.mine[0];
    const fav = a.favored;
    const queueX = [185, 280, 375];

    const commish: NpcSpec = {
      id: "commish",
      name: "The Commissioner",
      role: "Commissioner",
      look: cast("commish"),
      x: 665,
      scale: 1.05,
      facing: -1,
      mood: "smug",
      behavior: "pace",
      range: 40,
      speed: 28,
      voice: "commish",
      lines: [
        `Order! ${a.totalFines} open violations and not one of them is ${a.leader.manager}'s. That's called integrity.`,
        `${a.last.manager} is ${rec(a.last)}. I fined that. Retroactively. Twice.`,
        a.mostMoves.moves > 0
          ? `${a.mostMoves.manager} made ${a.mostMoves.moves} moves this week. The waiver wire filed a restraining order.`
          : "Nobody made a single move this week. I'm fining all of you for cowardice.",
        `${team.manager}, your file is thicker than your bench.`,
        "The complaints window is closed. It's been closed since Week 1. It's load-bearing.",
        "I'm not corrupt. I'm decisive, and the league leader happens to agree with every decision.",
        "Fines are payable in cash, Venmo, or public humiliation in the group chat.",
        "Order! ORDER! Somebody get me a sandwich and a scapegoat.",
      ],
    };

    const clerk: NpcSpec = {
      id: "clerk",
      name: "Clerk Dennis",
      role: "Clerk",
      look: cast("kevin"),
      x: 895,
      facing: -1,
      mood: "neutral",
      behavior: "idle",
      voice: "kevin",
      lines: [
        `Take a number. We're serving #1. It's ${a.leader.manager}. It's always ${a.leader.manager}.`,
        a.isLeader
          ? `${team.manager} has ${a.mine.length} violation${a.mine.length === 1 ? "" : "s"}. All waived. I stamp "waived" so hard my wrist hurts.`
          : `${team.manager} has ${a.mine.length} open violation${a.mine.length === 1 ? "" : "s"}. I have zero open feelings about it.`,
        "Form 27B: Request to Stop Losing. Denied. Pre-denied, actually. I stamp them in batches.",
        `I've processed ${a.totalFines} fines this week. My stamp is the only thing in this league on a real streak.`,
        "Appeals take six to eight business weeks. Good luck with that.",
        "Lunch is from nine to five.",
      ],
    };

    const gm: NpcSpec = {
      id: "gm",
      name: team.manager,
      role: "Defendant",
      look: gmLook(team),
      x: 545,
      facing: 1,
      mood: a.stance === "appeal" ? (team.streak <= -3 ? "panic" : "angry") : "smug",
      behavior: "wander",
      range: 35,
      speed: 45,
      voice: "gm",
      lines: gmLines(ctx, a),
    };

    const favored: NpcSpec = a.isLeader
      ? {
          id: "favored",
          name: fav.manager,
          role: "Runner-up",
          look: gmLook(fav),
          x: 785,
          facing: -1,
          mood: "angry",
          behavior: "idle",
          voice: "gm",
          lines: [
            `${team.manager} is ${rec(team)} and has never paid a fine. I want a full investigation.`,
            `I'm ${rec(fav)}. Second place. Treated like a peasant. Where's MY chair?`,
            `The trophy case already says ${short(team.name, 20)} on it. It's week ${data.week}!`,
            "The Commissioner laughed at my appeal. Not a chuckle. A full belly laugh.",
            `"${a.finesOf(team)[0].charge}" — waived. Must be nice.`,
          ],
        }
      : {
          id: "favored",
          name: fav.manager,
          role: "League leader",
          look: gmLook(fav),
          x: 785,
          facing: -1,
          mood: "smug",
          behavior: "idle",
          voice: "gm",
          lines: [
            `${rec(fav)} and zero fines. Clean living.`,
            "The Commish and I just have a lot in common. Mostly winning.",
            fav.streak > 0
              ? `${fav.streak}-game win streak. That's what happens when you're a friend of the office.`
              : `I lost last week and the Commish sent flowers. To me. Not the winner.`,
            `${team.manager}, want me to put in a word? It'll cost you.`,
            `My "${a.finesOf(fav)[0].charge.toLowerCase()}" fine? Waived. They're always waived.`,
            "Excuse me, my snack platter is here.",
          ],
        };

    const complainers: NpcSpec[] = a.complainers.map((c, i) => ({
      id: `c${i}`,
      name: c.manager,
      role: "In line",
      look: gmLook(c),
      x: queueX[2 - i],
      facing: 1,
      scale: [1, 0.97, 1.02][i],
      mood: c.streak <= -5 ? "panic" : c.streak < 0 ? "angry" : "neutral",
      behavior: "wander",
      range: 18,
      speed: 25,
      voice: "gm",
      lines: complainerLines(c, a),
    }));

    const janitor: NpcSpec = {
      id: "janitor",
      name: "Earl",
      role: "Janitor",
      look: cast("janitor"),
      x: 1075,
      facing: 1,
      mood: "sad",
      behavior: "pace",
      range: 14,
      speed: 18,
      voice: "janitor",
      lines: [
        `Shredding the ${team.manager} appeal. Commissioner said "file it." This is filing.`,
        `Third bag of ${a.last.manager} complaints today. Paper's still warm.`,
        "I've seen things go in this shredder. Trade offers. Real ones. Gone.",
        `If ${team.manager} asks, the appeal is "under review." The shredder is reviewing it.`,
        `${a.totalFines} fines this week and I gotta shred every appeal by hand. This machine is older than ${a.last.manager}'s last win.`,
        "I don't get paid enough to un-see that waiver activity.",
      ],
    };

    const reporter: NpcSpec = {
      id: "reporter",
      name: "Lou",
      role: "Press",
      look: cast("reporter"),
      x: 975,
      facing: -1,
      mood: "panic",
      behavior: "wander",
      range: 30,
      speed: 40,
      voice: "reporter",
      lines: [
        `Sources say ${a.leader.manager} hasn't paid a single fine. The source is me. I watched.`,
        `Comment on the ${team.manager} sanctions? No? I'll write "no comment" in a threatening font.`,
        `The trophy case says "reserved for ${short(a.leader.name, 20)}." It's week ${data.week}. That's a story.`,
        `${f.charge}. That's going on the front page. We don't have a back page.`,
        "Off the record, the Commissioner owns three gavels. Why three? What is the third one for?",
      ],
    };

    return [...complainers, gm, commish, favored, clerk, reporter, janitor];
  },

  script: (ctx) => {
    const { team } = ctx;
    const a = analyze(ctx);
    const [f1, f2] = a.mine;
    const L: { who: string; text: string }[] = [];
    const say = (who: string, text: string) => L.push({ who, text });
    let k = team.rosterId;

    say("commish", `Order! First on the docket: ${team.manager}, ${short(team.name, 26)}, ${rec(team)}, #${team.rank}.`);
    say("clerk", `Charge one: ${f1.charge.toLowerCase()}. ${f1.detail}.`);

    if (a.stance === "pardoned") {
      say("commish", `Waived! ${team.manager}, can I get you a coffee? A chair? A second trophy?`);
      say("gm", `All three. And fine ${a.complainers[0]?.manager ?? a.last.manager} for looking at me.`);
      say("commish", `Done. ${a.complainers[0]?.manager ?? a.last.manager}: ${penaltyFor(a.complainers[0] ?? a.last, "none", 2).toLowerCase()}.`);
      say("favored", `This is a fucking joke! I'm ${rec(a.favored)} and I've been fined for breathing!`);
      say("commish", `${a.favored.manager}, ${a.finesOf(a.favored)[0].charge.toLowerCase()}. ${a.finesOf(a.favored)[0].penalty}.`);
    } else if (a.stance === "gloat") {
      say("gm", `${defense(f1)} Also I'm ${rec(team)}, so I'll pay in wins.`);
      say("commish", `Smugness in my chambers? ${f1.penalty}. Plus a fine for that grin.`);
      say("gm", `Then fine ${a.leader.manager}! ${a.finesOf(a.leader)[0].charge}, it's right there on the board!`);
      say("favored", `Waived, sweetheart. Friend of the office.`);
      say("commish", `${a.leader.manager} is ${rec(a.leader)}. That's what good conduct looks like. Sit down.`);
    } else {
      say("gm", defense(f1));
      say("commish", ruling(f1, k++));
      say("gm", `This is bullshit! ${a.leader.manager} gets a chair and a snack platter!`);
      say("favored", "Some of us have a relationship with the office.");
      say("commish", `${a.leader.manager} is ${rec(a.leader)}. That's what good conduct looks like. Sit down.`);
    }

    if (f2 && !f2.waived) {
      say("clerk", `Charge two: ${f2.charge.toLowerCase()}. ${f2.detail}.`);
      say("gm", defense(f2));
      say("commish", ruling(f2, k++));
    }

    a.complainers.forEach((c, i) => {
      const cf = a.charge(c);
      const id = `c${i}`;
      if (i < 2) {
        say("clerk", `Next: ${c.manager}. ${cf.charge}. ${cf.detail}.`);
        say(id, defense(cf));
        say("commish", ruling(cf, k++));
      } else {
        say(id, `When do I get heard? I'm ${rec(c)} and I've been standing here all season!`);
        say("commish", `Never. ${penaltyFor(c, cf.code, 4)}, for interrupting.`);
      }
    });

    say("reporter", `Commissioner! Is it true ${a.leader.manager} hasn't paid a single fine all year?`);
    say("commish", "No comment. The press is fined for asking. Clerk, fine the press.");
    say("clerk", "Fined.");
    say("janitor", "Commish, the appeals box is jammed in the shredder again.");
    say("commish", "Then all appeals are denied. Court is adjourned! ...And reconvened. Next!");
    return L;
  },

  Background,
  Foreground,
};

export default room;
