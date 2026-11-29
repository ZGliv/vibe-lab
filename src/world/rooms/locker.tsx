import "./locker.css";
import playerNames from "@/data/players.json";
import { cast, gmLook, playerLook } from "../Character";
import type { Beat, Mood, NpcSpec, Player, RoomCtx, RoomDef } from "../types";

/* ---------- layout (room units; backdrop pixels x 0.7031) ---------- */

const FLOOR = 465;
/** Centres of the eight locker stalls. */
const STALLS = [284, 384, 484, 584, 683, 781, 880, 979];
const SIGN = { fontFamily: "var(--font-bebas), Impact, sans-serif" } as const;
const MARKER = { fontFamily: "'Marker Felt', 'Comic Sans MS', 'Chalkboard SE', cursive" } as const;
const INK = "#0f172a";

/** Where the scene is staged. */
const X = { s1: 360, s2: 465, gm: 650, janitor: 880, ladder: 912, newGuy: 1010, cut: 225, box: 262 };

/* ---------- real data ---------- */

type Drop = { name: string; when: string; traded: boolean };
type Entry = [string, string, string | null];

/** Name -> Sleeper id, so a player this team just cut can still walk in wearing his real headshot. */
let idByName: Map<string, string> | null = null;
function headshotFor(name: string): string | null {
  if (!idByName) {
    idByName = new Map();
    const rows = Object.entries(playerNames as unknown as Record<string, Entry>);
    // Prefer players currently on an NFL team when two share a name.
    for (const [id, [n, , nfl]] of rows) if (nfl && !idByName.has(n)) idByName.set(n, id);
    for (const [id, [n]] of rows) if (!idByName.has(n)) idByName.set(n, id);
  }
  const id = idByName.get(name);
  return id && /^\d+$/.test(id) ? `https://sleepercdn.com/content/nfl/players/thumb/${id}.jpg` : null;
}

function facts({ data, team }: RoomCtx) {
  const stories = data.stories.filter((s) => s.rosterId === team.rosterId);
  const onRoster = new Set(team.players.map((p) => p.name));
  const seen = new Set<string>();
  const drops: Drop[] = [];
  for (const s of stories)
    for (const name of s.dropped)
      if (!seen.has(name) && !onRoster.has(name)) {
        seen.add(name);
        drops.push({ name, when: s.when, traded: s.kind === "trade" });
      }
  const adds: string[] = [];
  for (const s of stories) for (const name of s.added) if (!adds.includes(name)) adds.push(name);

  const ordered = [...team.players.filter((p) => p.starter), ...team.players.filter((p) => !p.starter)];
  const stalls = ordered.slice(0, 8);
  const people = ordered.filter((p) => p.pos !== "DEF");
  const newGuy = people.find((p) => p.name === adds[0]);
  const starters = people.filter((p) => p.starter && p !== newGuy);
  const cut = drops[0];
  const cutFace = cut ? headshotFor(cut.name) : null;
  const byRank = [...data.teams].sort((a, b) => a.rank - b.rank);

  return {
    team,
    m: team.manager,
    drops,
    adds,
    isNew: (p: Player) => adds.includes(p.name),
    stalls,
    newGuy,
    newGuyHasStall: !!newGuy && stalls.includes(newGuy),
    s1: starters[0] as Player | undefined,
    s2: starters[1] as Player | undefined,
    cut,
    cutFace,
    /** Added and cut again inside the story window. */
    boomerang: adds[0] && seen.has(adds[0]) ? adds[0] : undefined,
    leader: byRank[0],
    byRank,
    rec: `${team.wins}-${team.losses}`,
    n: Math.abs(team.streak),
    tone: team.streak >= 2 ? "roll" : team.streak <= -2 ? "collapse" : "meh",
    moves: team.moves,
  } as const;
}
type Facts = ReturnType<typeof facts>;

const pid = (p: Player) => `p-${p.id}`;
const lastName = (name: string) => name.split(" ").slice(-1)[0];

/* ---------- the scene ---------- */

/** A rival manager for the players to trash: never the followed team. */
function target(f: Facts) {
  const others = f.byRank.filter((t) => t.rosterId !== f.team.rosterId);
  if (f.tone === "roll") return others[0];
  if (f.tone === "collapse") return f.team.rank === f.byRank.length ? others[0] : others[others.length - 1];
  return f.byRank.find((t) => t.rank === f.team.rank + 1) ?? f.byRank.find((t) => t.rank === f.team.rank - 1) ?? others[0];
}

/**
 * The loop never starts or ends: the manager is always mid-speech, and the last beat
 * ("From the top") rolls straight back into the first.
 */
function scene(f: Facts): Beat[] {
  const B: Beat[] = [];
  const s1 = f.s1 ? pid(f.s1) : "gm";
  const s2 = f.s2 ? pid(f.s2) : s1;
  const add = f.newGuy?.name ?? f.adds[0];
  const ng = f.newGuy ? pid(f.newGuy) : undefined;
  const t = target(f);
  const trec = `${t.wins}-${t.losses}`;

  // ---- Premise in the first two beats. ----
  if (f.tone === "roll") {
    // Premise: the manager takes credit for a streak he had nothing to do with; the players hate him anyway.
    B.push({ who: "gm", do: "walk", to: X.gm, text: `...${f.n} straight! And who set this lineup? THIS guy.` });
    B.push({ who: s1, do: "walk", to: X.s1, text: `You set it in September and forgot your password, ${f.m}.` });
    B.push({ who: s2, text: `We're winning like a car rolling downhill. With a dead guy at the wheel.` });
    B.push({ who: s1, text: `And ${t.manager}'s team is ${trec}. Their GM is somehow a bigger dumbass than ours.` });
  } else if (f.tone === "collapse") {
    // Premise: a delusional comeback speech while the room, and the roster, fall apart around him.
    B.push({ who: "gm", do: "walk", to: X.gm, text: `...${f.n} straight losses. You know who else did that? Nobody. We're pioneers.` });
    B.push({ who: s1, do: "walk", to: X.s1, text: `Pioneers died of dysentery, ${f.m}.` });
    B.push({ who: "gm", do: "shake", fx: "quake", text: `And they died PROUD!` });
    B.push({ who: s2, text: `${t.manager} is ${trec}. I'd rather play for him, and he's a fucking idiot.` });
  } else {
    // Premise: a speech so perfectly mediocre it puts the room to sleep, and the only cure is violence.
    B.push({ who: "gm", do: "walk", to: X.gm, text: `...so we are ${f.rec}. Not good. Not bad. Let's go out there and be... that.` });
    B.push({ who: s1, do: "walk", to: X.s1, text: `Is that the speech?` });
    B.push({ who: "gm", text: `That was part one of nine.`, pause: 300 });
    B.push({ who: s2, text: `${t.manager} is right next to us at ${trec}. Two shit teams, and his at least tries.` });
  }

  // ---- Every real add or drop drags the janitor in with his ladder. ----
  const many = f.moves >= 3;
  let janitorDown = false;
  if (add) {
    B.push(
      f.boomerang
        ? { who: "gm", text: `We signed ${add}. Then we cut ${add}. That's called agility.` }
        : { who: "gm", do: "cheer", text: `And give it up for our new weapon: ${add}!` },
    );
    B.push({
      who: "janitor",
      do: "enter",
      to: X.janitor,
      text: many ? `${f.moves} moves this week! I'm out of label tape. I'm writing names in ketchup.` : `${lastName(add)}? I JUST screwed in the last guy's plate!`,
    });
    if (ng) {
      B.push({ who: ng, do: "enter", to: X.newGuy, text: `Hi. Which locker's mine?` });
      if (!f.cutFace) B.push({ who: s1, text: `Don't unpack. ${f.m} cuts guys faster than he learns their names.` });
    }
    B.push({ who: "janitor", do: "fall", fx: "quake", text: `AAH, MY LADDER—`, pause: 300 });
    janitorDown = true;
  } else if (!f.cut) {
    // No moves at all: the silence itself is the threat.
    B.push({ who: "janitor", do: "enter", to: X.janitor, text: `Not one roster move all week. No plates, no boxes. I don't like it.` });
    B.push({ who: "gm", text: `It's called patience.` });
    B.push({ who: "janitor", do: "exit", text: `It's called a dead phone. I'm leaving the ladder up.` });
  }

  if (f.cut && f.cutFace) {
    B.push({ who: "cut", do: "enter", to: X.cut, text: `${f.cut.traded ? "Traded" : "Cut"} ${f.cut.when}. Just here for my box.` });
    B.push({
      who: s1,
      text: add && add !== f.cut.name ? `He dumped you for ${lastName(add)}? Brother, I'm sorry. For both of you.` : `Get out while you can, man. Run.`,
    });
    B.push({ who: "cut", do: "exit", text: `Good luck, fellas. You'll fucking need it.` });
  } else if (f.cut) {
    B.push({ who: "gm", text: `We also said goodbye to ${f.cut.name}. Tough call. My call. Great call.` });
  }
  if (janitorDown) B.push({ who: "janitor", do: "exit", text: many ? `Don't get up. I'll crawl. Call me when he signs the next one.` : `I'll see myself out.` });

  // ---- Somebody goes down, the manager gets hit, and it all resets. ----
  if (f.tone === "roll") {
    B.push({ who: s2, do: "fall", text: `Zzzz.`, pause: 300 });
    B.push({ who: s1, text: `Leave him. He was asleep for the last win too. He's part of the streak now.` });
    B.push({ who: "gm", do: "jump", text: `Hands in! On three!` });
    B.push({ who: s1, do: "fight", with: "gm", text: `Sorry. Superstition. We kick his ass before every win.` });
  } else if (f.tone === "collapse") {
    B.push({ who: "gm", text: `I'm not quitting. I'm not resigning. I'm not even reading the group chat.` });
    B.push({ who: s2, do: "fall", text: `The group chat is called "Fire ${lastName(f.m)}." I'm gonna lie here till the deadline.`, pause: 300 });
    B.push({ who: "gm", do: "cheer", text: `Hands in! "COMEBACK" on three!` });
    B.push({ who: s1, do: "fight", with: "gm", text: `That's for every lineup you've ever set.` });
  } else {
    B.push({ who: s2, do: "fall", text: `Zzzz.`, pause: 300 });
    B.push({ who: "gm", text: `Part two: being ${f.rec} is a mindset. Part three—` });
    B.push({ who: s1, do: "fight", with: "gm", text: `I just saved us six parts.` });
  }
  // The button rolls straight back into the first beat, where everyone walks back to their marks.
  B.push({ who: "gm", do: "getup", text: f.tone === "collapse" ? `Okay. Great energy. From the top.` : `Okay. From the top.`, pause: 400 });
  return B;
}

/* ---------- room ---------- */

function gmMood(t: RoomCtx["team"]): Mood {
  if (t.streak >= 2) return "smug";
  if (t.streak <= -2) return "panic";
  return "neutral";
}

const room: RoomDef = {
  id: "locker",
  name: "Locker Room",
  width: 1260,
  floorY: FLOOR,
  spawnX: 230,
  doors: [
    { x: 72, to: "hub", label: "Main Street" },
    { x: 1180, to: "stadium", label: "The Stadium" },
  ],
  blurb: (ctx) => {
    const f = facts(ctx);
    const pep = f.tone === "roll" ? `a ${f.n}-game win streak pep talk` : f.tone === "collapse" ? `a pep talk ${f.n} losses too late` : `a ${f.rec} pep talk`;
    const jan = f.moves === 0 ? "the janitor is suspicious of the silence" : f.cut ? `${f.cut.name} is collecting his box` : `the janitor is back up the ladder`;
    return `${ctx.team.manager} is giving ${pep}; ${jan}.`;
  },
  npcs: (ctx) => {
    const f = facts(ctx);
    const { team } = ctx;
    const list: NpcSpec[] = [];
    const starMood: Mood = f.tone === "roll" ? "smug" : f.tone === "collapse" ? "angry" : "neutral";

    [f.s1, f.s2].forEach((p, k) => {
      if (!p) return;
      list.push({
        id: pid(p),
        name: p.name,
        role: "Starter",
        look: playerLook(p, team),
        x: k ? X.s2 : X.s1,
        facing: 1,
        scale: k ? 0.97 : 1.02,
        behavior: "idle",
        voice: "player",
        mood: starMood,
        lines: [
          f.tone === "roll" ? `We're winning. He's taking credit. Those are two separate facts.` : f.tone === "collapse" ? `I check my phone before kickoff to see if I'm still on this team.` : `We're ${f.rec}. A participation trophy with a group chat.`,
          `${f.m} said "trust the process." I asked what the process was. He said "vibes."`,
          f.cut ? `${f.cut.name} had the stall next to mine. Now he's a cardboard box.` : `Nobody's been cut in a while. Everybody's nervous.`,
          `${target(f).manager}'s team is ${target(f).wins}-${target(f).losses}. Their GM drafts like he's reading the list upside down.`,
          `Every time the janitor walks by with a screwdriver, I stop breathing.`,
        ],
      });
    });

    list.push({
      id: "gm",
      name: team.manager,
      role: "GM",
      look: gmLook(team),
      x: X.gm,
      facing: -1,
      behavior: "idle",
      voice: "gm",
      mood: gmMood(team),
      lines: [
        f.tone === "roll" ? `I'd like to thank the one person who made this streak possible: me.` : f.tone === "collapse" ? `Nobody panic. I have a speech, and it is laminated.` : `Average is just excellent that hasn't happened yet.`,
        add(f) ? `${add(f)} is the missing piece. I watched one highlight. ONE. That's conviction.` : `No moves this week. That's called confidence. Or my phone died.`,
        f.leader.rosterId === team.rosterId ? `First place. Everybody's chasing us. Badly.` : `${f.leader.manager} is first. Fluke. Long fluke.`,
      ],
    });

    list.push({
      id: "janitor",
      name: "Equipment Manager",
      role: "Janitor",
      look: cast("janitor"),
      x: X.janitor,
      facing: -1,
      offstage: true,
      behavior: "idle",
      voice: "janitor",
      mood: f.moves >= 4 ? "panic" : f.moves >= 2 ? "angry" : "neutral",
      lines: [
        f.moves === 0 ? `Zero moves this week. I don't trust it.` : `${f.moves} moves this week. My screwdriver has a limp.`,
        f.cut ? `${f.cut.name}. Plate made, plate unscrewed, box packed. Sandwiches last longer.` : `My ladder's been out so long it's got squatter's rights.`,
        `Don't learn anybody's name in here. Seriously. Don't.`,
      ],
    });

    if (f.newGuy) {
      const p = f.newGuy;
      list.push({
        id: pid(p),
        name: p.name,
        role: "New signing",
        look: playerLook(p, team),
        x: X.newGuy,
        facing: -1,
        offstage: true,
        behavior: "idle",
        voice: "player",
        mood: "panic",
        lines: [
          `Which locker's mine? Anybody? Hello?`,
          `The janitor measured me for a box during orientation.`,
          `${f.m} called me "the missing piece." He called the last guy that too.`,
        ],
      });
    }

    if (f.cut && f.cutFace) {
      list.push({
        id: "cut",
        name: f.cut.name,
        role: f.cut.traded ? "Traded" : "Cut",
        look: { art: "player", face: f.cutFace, hue: 0 },
        x: X.cut,
        facing: 1,
        offstage: true,
        behavior: "idle",
        voice: "player",
        mood: "sad",
        lines: [`I'm just here for my box.`, `They didn't even let me use the hook.`, `Tell ${f.m} I said nothing. He'll know what it means.`],
      });
    }
    return list;
  },
  script: (ctx) => scene(facts(ctx)),
  Background: (ctx) => <LockerBackground {...ctx} />,
};

const add = (f: Facts) => f.newGuy?.name ?? f.adds[0];

export default room;

/* ---------- overlays ---------- */

function fit(text: string, max: number, width: number) {
  return Math.min(max, width / Math.max(1, text.length * 0.47));
}

/** Nameplate on the stall header, photo hung over the shelf, above the characters' heads. */
function Stall({ p, x, i, isNew, old }: { p: Player; x: number; i: number; isNew: boolean; old?: Drop }) {
  const parts = p.name.split(" ");
  const name = (p.name.length > 14 && parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(" ")}` : p.name).toUpperCase();
  const photo = p.headshot.includes("/players/");
  const id = `locker-ph-${i}`;
  return (
    <g transform="translate(0 -46)">
      <rect x={x - 45} y={138} width={90} height={32} rx={3} fill="#f3ecd2" stroke={INK} strokeWidth={2} />
      {isNew && <rect x={x - 44} y={139} width={88} height={6} fill="#fde047" opacity={0.8} />}
      <text x={x} y={157} textAnchor="middle" fontSize={fit(name, 16, 82)} fill={INK} style={SIGN}>
        {name}
      </text>
      <text x={x} y={167} textAnchor="middle" fontSize={8} fontWeight={700} fill="#475569" letterSpacing={0.5}>
        {p.pos} · {p.nfl ?? "FA"}
      </text>

      <rect x={x - 37} y={176} width={74} height={56} rx={9} fill="#fff" stroke={INK} strokeWidth={3} />
      <clipPath id={id}>
        <rect x={x - 33} y={180} width={66} height={48} rx={6} />
      </clipPath>
      <rect x={x - 33} y={180} width={66} height={48} fill="#e5e7eb" />
      <image
        href={p.headshot}
        x={x - 33}
        y={photo ? 180 : 184}
        width={66}
        height={photo ? 48 : 40}
        preserveAspectRatio={photo ? "xMidYMid slice" : "xMidYMid meet"}
        clipPath={`url(#${id})`}
      />

      {old && (
        <g transform={`translate(${x - 34} 236)`}>
          <g className="locker-swing">
            <circle cx={4} cy={4} r={2} fill={INK} />
            <rect x={0} y={0} width={68} height={18} rx={2} fill="#cbbf9a" stroke={INK} strokeWidth={1.5} />
            <text x={34} y={13} textAnchor="middle" fontSize={fit(old.name.toUpperCase(), 11, 62)} fill="#57534e" style={SIGN}>
              {old.name.toUpperCase()}
            </text>
            <path d="M3 3 L65 15 M3 15 L65 3" stroke="#dc2626" strokeWidth={2.4} strokeLinecap="round" />
          </g>
        </g>
      )}

      {isNew && (
        <g transform={`translate(${x + 40} 138)`}>
          <g className="locker-new">
            <path d="M0 -15 L4 -6 L15 -7 L8 1 L12 11 L1 6 L-8 13 L-7 3 L-15 -2 L-5 -6 Z" fill="#22c55e" stroke={INK} strokeWidth={1.5} />
            <text x={0} y={3} textAnchor="middle" fontSize={9} fill="#fff" style={SIGN}>
              NEW
            </text>
          </g>
        </g>
      )}
    </g>
  );
}

function CutBox({ d }: { d: Drop }) {
  return (
    <g transform={`translate(${X.box} 408) rotate(-3)`}>
      <path d="M-38 -46 L-47 -57 L-4 -57 L0 -46 Z" fill="#b9864f" stroke={INK} strokeWidth={1.5} />
      <path d="M38 -46 L46 -56 L6 -56 L0 -46 Z" fill="#c8955c" stroke={INK} strokeWidth={1.5} />
      <rect x={-38} y={-46} width={76} height={46} fill="#d4a46a" stroke={INK} strokeWidth={2} />
      <text x={0} y={-32} textAnchor="middle" fontSize={fit(d.name, 11, 70)} fill={INK} style={MARKER}>
        {d.name}
      </text>
      <g transform="translate(0 -14) rotate(-9)">
        <rect x={-27} y={-10} width={54} height={18} rx={2} fill="none" stroke="#dc2626" strokeWidth={2.2} />
        <text x={0} y={4.5} textAnchor="middle" fontSize={15} fill="#dc2626" style={SIGN}>
          {d.traded ? "TRADED" : "CUT"}
        </text>
      </g>
    </g>
  );
}

/** A ladder leaning on the stall where the janitor keeps swapping plates. */
function Ladder() {
  const l = X.ladder - 24;
  const r = X.ladder + 24;
  return (
    <g stroke={INK} strokeWidth={2.5} strokeLinecap="round">
      <path d={`M${l - 14} 405 L${l + 6} 150 M${r - 6} 405 L${r + 14} 150`} stroke="#94a3b8" strokeWidth={7} />
      <path d={`M${l - 14} 405 L${l + 6} 150 M${r - 6} 405 L${r + 14} 150`} fill="none" strokeWidth={1.5} />
      {[0, 1, 2, 3, 4, 5, 6].map((k) => {
        const y = 380 - k * 36;
        const t = (405 - y) / 255;
        return <line key={k} x1={l - 14 + 20 * t} y1={y} x2={r - 6 + 20 * t} y2={y} stroke="#64748b" strokeWidth={5} />;
      })}
    </g>
  );
}

/** The one big sign: the whiteboard, scrawled over in marker. */
function Whiteboard({ f }: { f: Facts }) {
  const [big, small, color] =
    f.tone === "roll" ? [`W${f.n}`, "DON'T TOUCH IT", "#15803d"] : f.tone === "collapse" ? [`L${f.n}`, "WHO DID THIS", "#dc2626"] : [f.rec, "FINE. I GUESS.", "#1d4ed8"];
  return (
    <g>
      <rect x={1073} y={130} width={180} height={98} fill="#f1f5f9" />
      <text x={1163} y={186} textAnchor="middle" fontSize={56} fill={color} style={MARKER} transform="rotate(-4 1163 186)">
        {big}
      </text>
      <text x={1163} y={218} textAnchor="middle" fontSize={22} fill={INK} style={MARKER}>
        {small}
      </text>
    </g>
  );
}

function LockerBackground(ctx: RoomCtx) {
  const f = facts(ctx);
  // The cut player's box disappears once he has walked off with it (off the left edge, or heading out).
  const face = f.cutFace ? f.cutFace.split("/").pop() : null;
  const css = face
    ? `svg:has(g[data-walk][transform^="translate(-"] image[href$="/${face}"]) .locker-box,` +
      `svg:has(g[data-walk="1"] > g[transform^="scale(-"] image[href$="/${face}"]) .locker-box{visibility:hidden}`
    : "";
  return (
    <>
      <image href="/art/locker.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />
      {css && <style>{css}</style>}
      {f.stalls.map((p, i) => (
        <Stall key={p.id} p={p} x={STALLS[i]} i={i} isNew={f.isNew(p)} old={f.drops[i]} />
      ))}
      <Whiteboard f={f} />
      <Ladder />
      {f.cut && (
        <g className="locker-box">
          <CutBox d={f.cut} />
        </g>
      )}
    </>
  );
}
