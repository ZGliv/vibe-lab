import { cast, gmLook, playerLook } from "../Character";
import type { Beat, NpcSpec, Player, RoomCtx, RoomDef, Team } from "../types";

const FLOOR = 478;
/** Podium centre. The GM hides behind it; the PR guy ends up behind it. */
const GM_X = 990;
const PR_X = 1110;
const PR_CUT_IN = 1052;
const DALE_X = 680;
const BRENDA_X = 800;
const FAINT_X = 885;
const SIGN = { fontFamily: "var(--font-bebas), Impact, sans-serif" } as const;
const INK = "#0f172a";

type Scene = "collapse" | "roll" | "churn" | "mid";

const ord = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
};
const uniq = (xs: string[]) => xs.filter((x, i) => xs.indexOf(x) === i);

/** What the data says about the followed team, and which press conference that earns them. */
function facts({ data, team }: RoomCtx) {
  const n = data.teams.length;
  const byRank = [...data.teams].sort((a, b) => a.rank - b.rank);
  const leader = byRank[0];
  const second = byRank[1] ?? leader;
  // The rival they get asked about: the leader, or whoever is chasing them if they ARE the leader.
  const rival: Team = leader.rosterId === team.rosterId ? second : leader;
  const stories = data.stories.filter((s) => s.rosterId === team.rosterId);
  const added = uniq(stories.flatMap((s) => s.added));
  const dropped = uniq(stories.flatMap((s) => s.dropped));
  const flip = stories.find((s) => s.headline.includes("after signing him") && s.dropped.length);
  const real = team.players.filter((p) => p.pos !== "DEF");
  const fresh = added.map((name) => real.find((p) => p.name === name)).find(Boolean) as Player | undefined;
  const churn = team.moves >= 3 || stories.length >= 3 || !!flip;
  const W = Math.max(0, team.streak);
  const L = Math.max(0, -team.streak);
  const scene: Scene =
    team.streak <= -3 || team.rank === n
      ? "collapse"
      : team.streak >= 3 || team.rank === 1
        ? "roll"
        : churn && fresh
          ? "churn"
          : "mid";
  return { n, leader, rival, stories, added, dropped, flip, fresh, churn, W, L, scene };
}

function sponsors(ctx: RoomCtx): string[] {
  const { team } = ctx;
  const f = facts(ctx);
  const sets: Record<Scene, string[]> = {
    collapse: ["SKIP TOWN MOVERS", "SUE-4-LESS LAW", "LAST CHANCE PAWN", "BOX & FLEE STORAGE", "DISCOUNT TISSUES", "ANTACID KING"],
    roll: ["GOLDEN YACHTS", "SMUG WATCH CO.", "BRONZE STATUES", "CHAMPAGNE DEPOT", "EGO INFLATABLES", "TROPHY POLISH"],
    churn: ["REVOLVING DOOR INC.", "NAME TAGS R US", "U-TURN AUTO", "BURNER PHONES", "SPEED DATING CO.", "WHO? INSURANCE"],
    mid: ["BEIGE PAINT CO.", "MID MATTRESS", "OKAY-ISH INSURANCE", "TAP WATER INC.", "PLAIN TOAST CO.", "ZZZ PILLOWS"],
  };
  const list = [...sets[f.scene]];
  if (team.rank === 1) list[0] = "LUXURY YACHT DEALER";
  if (team.rank === f.n) list[0] = "BASEMENT WATERPROOFING";
  return list;
}

const room: RoomDef = {
  id: "press",
  name: "Press Room",
  width: 1260,
  floorY: FLOOR,
  spawnX: 560,
  doors: [
    { x: 88, to: "hub", label: "Main Street" },
    { x: 1180, to: "studio", label: "LJR Studios" },
  ],
  blurb: (ctx) => {
    const { team } = ctx;
    const f = facts(ctx);
    if (f.scene === "collapse") return `${team.manager} swears everything is under control. The press conference disagrees.`;
    if (f.scene === "roll") return `${team.manager} called a press conference to accept applause. Nobody is clapping.`;
    if (f.scene === "churn") return `${team.manager} is holding a presser between waiver claims and can't name the roster.`;
    return `${team.manager} is holding a press conference nobody asked for, about a team nobody is mad at.`;
  },

  npcs: (ctx) => {
    const { team } = ctx;
    const f = facts(ctx);
    const M = team.manager;
    const bad = f.scene === "collapse";
    const npcs: NpcSpec[] = [
      {
        id: "dale",
        name: "Dale Pruitt",
        role: "Waiver Wire Gazette",
        look: cast("reporter"),
        x: DALE_X,
        facing: 1,
        mood: "neutral",
        voice: "reporter",
        lines: [
          `Thirty-four years on this beat. I've never been surprised once.`,
          `I write the headline before the presser. Saves time.`,
          bad ? `I already filed it. "${M}: Not Under Control."` : `I'm only here for the donuts.`,
        ],
      },
      {
        id: "brenda",
        name: "Brenda Vasquez-Holt",
        role: "Little Jerusalem Ledger",
        look: cast("reporter"),
        x: BRENDA_X,
        scale: 0.93,
        facing: 1,
        mood: "smug",
        voice: "reporter",
        lines: [
          `I don't ask questions. I ask follow-ups to questions you haven't survived yet.`,
          `My spreadsheet has ${M} highlighted. Not in a good colour.`,
          `${f.rival.manager} returns my calls. Just saying.`,
        ],
      },
      {
        id: "pr",
        name: "PR guy Todd",
        role: "Take the podium",
        look: cast("kevin"),
        x: PR_X,
        scale: 0.95,
        facing: -1,
        mood: bad ? "panic" : "neutral",
        voice: "kevin",
        action: "press",
        lines: [
          `${M} is done talking. You're up, intern.`,
          `Rule one: deny. Rule two: deny harder. There is no rule three.`,
          `Tap me when you're ready. Nobody's ever ready.`,
        ],
      },
      {
        id: "gm",
        name: M,
        role: team.name,
        look: gmLook(team),
        x: GM_X,
        facing: -1,
        offstage: true,
        voice: "gm",
        mood: bad ? "panic" : f.scene === "roll" ? "smug" : "neutral",
        lines: [
          bad ? `Everything is under control. Stop looking at me like that.` : `No comment. That was also a comment. Strike that.`,
          `I'd like to speak directly to ${f.rival.manager}: I'm coming. Eventually.`,
          f.added[0] ? `${f.added[0]} is the piece. I'm not explaining what a piece is.` : `Moves are for teams with problems.`,
        ],
      },
      {
        id: "rick",
        name: "Rick",
        role: "Heckler",
        look: cast("rick"),
        x: 555,
        scale: 0.95,
        mood: "angry",
        offstage: true,
        voice: "rick",
        lines: [
          `I don't have a press pass. I have a VOICE.`,
          `Security keeps asking me to leave. I keep saying no. It's working.`,
          bad ? `FIRE ${M.toUpperCase()} INTO THE SUN!` : `BORING! I DROVE HERE FOR A DISASTER!`,
        ],
      },
      {
        id: "lou",
        name: "Big Lou",
        role: "Security",
        look: cast("bartender"),
        x: 455,
        offstage: true,
        voice: "bartender",
        lines: [`Rick. Out.`, `I've thrown Rick out of this room every week this season.`, `No press pass, no presser.`],
      },
    ];
    if (f.scene === "churn" && f.fresh) {
      npcs.push({
        id: "guy",
        name: f.fresh.name,
        role: "Just signed",
        look: playerLook(f.fresh, team),
        x: 575,
        facing: 1,
        offstage: true,
        mood: "panic",
        voice: "player",
        lines: [
          `${f.fresh.name}. Just signed. Should I unpack?`,
          `${M} called me "the piece." The piece of what?`,
          `Everyone keeps telling me not to learn the playbook.`,
        ],
      });
    }
    return npcs;
  },

  // The scene loops forever: it always "starts" with the GM walking back out for another try,
  // and always "ends" with Todd covering at the podium, so any point is a fine place to walk in.
  script: (ctx) => {
    const { data, team } = ctx;
    const f = facts(ctx);
    const M = team.manager;
    const others = data.teams.filter((t) => t.rosterId !== team.rosterId);
    const bottom = [...others].sort((a, b) => b.rank - a.rank)[0];
    const cold = [...others].sort((a, b) => a.streak - b.streak)[0];
    const mover = [...others].sort((a, b) => b.moves - a.moves || a.rank - b.rank)[0];
    const above = others.find((t) => t.rank === team.rank - 1) ?? f.leader;
    const b: Beat[] = [];
    const beat = (x: Beat) => b.push(x);

    if (f.scene === "collapse") {
      // Premise: M keeps coming back out to insist "everything is under control"; every question proves otherwise, until M faints.
      const a1 = f.added[0];
      const d1 = f.dropped[0];
      beat({ who: "pr", do: "walk", to: PR_X, text: `Oh no. ${M}'s coming back out.` });
      beat({ who: "gm", do: "enter", to: GM_X, fx: "flash", text: `I've had some water. Everything is under control.` });
      beat({ who: "dale", text: f.L >= 2 ? `You've lost ${f.L} straight.` : `You're dead last.` });
      beat({ who: "gm", do: "shake", text: `At least I'm not ${bottom.manager}. ${bottom.manager} is a crime scene with a logo.` });
      beat({
        who: "brenda",
        text: a1 && d1 ? `You cut ${d1} for ${a1}. Was that control?` : `You made zero moves while it burned. Was that control?`,
      });
      beat({ who: "pr", do: "walk", to: PR_CUT_IN, text: `Great questions! That's all the time we—` });
      beat({ who: "gm", text: `Todd. I am FINE. Sit down.` });
      beat({ who: "rick", do: "enter", fx: "quake", text: `FIRE THIS DUMBASS INTO THE FUCKING SUN!` });
      beat({ who: "lou", do: "enter", text: `Rick. Out.` });
      beat({ who: "rick", text: `Make me, you bearded fridge.` });
      beat({ who: "lou", do: "fight", with: "rick", text: `Made you.` });
      beat({ who: "rick", do: "exit", text: `I'M FINE! TELL ${f.leader.manager.toUpperCase()} I'M FINE!` });
      beat({ who: "brenda", fx: "flash", text: `Is there any scenario where you get fired?` });
      beat({ who: "gm", do: "walk", to: FAINT_X, text: `No scenario. I'm under control. I'm extremely—` });
      beat({ who: "gm", do: "fall", fx: "flash", pause: 700 });
      beat({ who: "dale", text: `Is that a "no comment"?` });
      beat({ who: "pr", do: "walk", to: GM_X, text: `${M} needs a minute. ${M} always needs a minute.`, pause: 800 });
      return b;
    }

    if (f.scene === "roll") {
      // Premise: M keeps calling pressers to be applauded; nobody claps; one question about the streak ending makes M flee.
      const brag = f.W >= 2 ? `${f.W} straight wins.` : `First place.`;
      beat({ who: "pr", do: "walk", to: PR_X, text: `Here we go. ${M}'s back for another lap.` });
      beat({ who: "gm", do: "enter", to: GM_X, fx: "flash", text: `${brag} Please, hold your applause.`, pause: 700 });
      beat({ who: "dale", text: `Nobody's applauding.` });
      beat({ who: "brenda", text: `Is ${f.rival.manager} a threat?` });
      beat({ who: "gm", do: "spin", text: `${f.rival.manager}? I've seen scarier rosters on a cereal box.` });
      beat({ who: "pr", do: "walk", to: PR_CUT_IN, text: `Wonderful energy! Let's end on a hi—` });
      beat({ who: "gm", text: `Todd, sit. I'm taking questions until somebody builds me a statue.` });
      beat({ who: "rick", do: "enter", fx: "quake", text: `FRAUD! LUCKY FUCKING FRAUD!` });
      beat({ who: "gm", do: "fight", with: "rick", text: `Put THAT on the statue.` });
      beat({ who: "lou", do: "enter", text: `Rick. Out. Again.` });
      beat({ who: "rick", do: "exit", text: `I'LL BE BACK WHEN YOU LOSE!` });
      beat({ who: "brenda", fx: "flash", text: `What happens when the streak ends?`, pause: 600 });
      beat({ who: "gm", do: "shake", text: `...Ends?` });
      beat({ who: "dale", text: `Streaks end, champ. Ask ${cold.manager}.` });
      beat({ who: "gm", do: "run", to: 1150, text: `I DON'T HAVE TO LISTEN TO THIS!` });
      beat({ who: "gm", do: "exit" });
      beat({ who: "pr", do: "walk", to: GM_X, text: `${M} will be right back to accept more applause.`, pause: 800 });
      return b;
    }

    if (f.scene === "churn" && f.fresh) {
      // Premise: M has churned the roster so hard M doesn't recognise the guy just signed, and cuts him live at the podium.
      const p = f.fresh.name;
      const gone = f.dropped[0];
      const shot =
        mover.moves > 0
          ? `Better than ${mover.manager}. ${mover.manager} adds guys just to feel something.`
          : `Better than ${f.leader.manager}, who's scared of the add button.`;
      beat({ who: "pr", do: "walk", to: PR_X, text: `${M}'s back out. Everybody hide your phones.` });
      beat({ who: "gm", do: "enter", to: GM_X, fx: "flash", text: `Quick one. I've got waivers in four minutes.` });
      beat({ who: "dale", text: `${Math.max(team.moves, f.stories.length)} moves this week. Do you know who's on your team?` });
      beat({ who: "gm", text: shot });
      beat({ who: "guy", do: "enter", text: `Hi! ${p}. You just signed me. Where do I sit?` });
      beat({ who: "gm", text: `Who let a reporter in?` });
      beat({ who: "guy", do: "jump", text: `I'm on your TEAM.` });
      beat({
        who: "brenda",
        text: f.flip ? `He is. And ${f.flip.dropped[0]} was too, for about a day.` : gone ? `He is. So was ${gone}. Keep up.` : `He is. You signed him.`,
      });
      beat({ who: "pr", do: "walk", to: PR_CUT_IN, text: `Let's wrap before anyone else gets cut—` });
      beat({ who: "rick", do: "enter", fx: "quake", text: `IT'S A ROSTER, NOT A FUCKING AIRBNB!` });
      beat({ who: "lou", do: "enter", text: `Rick. Out.` });
      beat({ who: "lou", do: "fight", with: "rick", text: `Checkout was at noon.` });
      beat({ who: "rick", do: "exit", text: `ONE STAR! ONE FUCKING STAR!` });
      beat({ who: "gm", do: "spin", fx: "flash", text: `Done. ${p}, you've been released.` });
      beat({ who: "guy", do: "fall", text: `I didn't even unpack.` });
      beat({ who: "gm", do: "run", to: 1150, text: `Waivers cleared! Gotta go!` });
      beat({ who: "gm", do: "exit" });
      beat({ who: "pr", do: "walk", to: GM_X, text: `${M} will be right back. With a different roster.`, pause: 800 });
      return b;
    }

    // Premise: nobody cares about a middling team, so M keeps trying bigger stunts for attention, ending with begging Rick to punch them.
    beat({ who: "pr", do: "walk", to: PR_X, text: `${M}'s back out. Everybody look busy.` });
    beat({ who: "gm", do: "enter", to: GM_X, text: `Okay. Hit me with the tough questions.` });
    beat({ who: "dale", text: `We came for the donuts.` });
    beat({ who: "brenda", text: `${ord(team.rank)} place. Is anyone, anywhere, mad about this team?` });
    beat({ who: "gm", do: "jump", text: `I'm unpredictable! I could do ANYTHING!` });
    beat({ who: "dale", text: `That was a very predictable jump.` });
    beat({ who: "pr", do: "walk", to: PR_CUT_IN, text: `Great, so that's everything—` });
    beat({ who: "gm", fx: "flash", text: `Todd, sit. Hot take: ${above.manager} is a fraud and ${bottom.manager} should be in jail.` });
    beat({ who: "brenda", text: `${above.manager} is ahead of you.` });
    beat({ who: "rick", do: "enter", fx: "quake", text: `BORING! I DROVE FORTY MINUTES FOR A DISASTER!` });
    beat({ who: "gm", do: "run", to: 650, text: `Rick! Finally! Hit me! It's content!` });
    beat({ who: "rick", do: "fight", with: "gm", text: `There. Content.` });
    beat({ who: "lou", do: "enter", text: `Rick. Out.` });
    beat({ who: "rick", do: "exit", text: `WORTH IT!` });
    beat({ who: "gm", text: `Did anybody get that? Dale? Dale.` });
    beat({ who: "dale", text: `Anyone want lunch?` });
    beat({ who: "pr", do: "walk", to: GM_X, text: `${M} is fine. As always. Exactly fine.`, pause: 800 });
    return b;
  },

  Background: (ctx) => {
    const list = sponsors(ctx);
    const cells = [0, 1, 2].flatMap((r) => [0, 1].map((c) => ({ r, c })));
    return (
      <>
        <image href="/art/press.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />

        <rect x={51} y={83} width={40} height={19} fill="#22c55e" stroke={INK} strokeWidth={1.5} />
        <text x={71} y={98} textAnchor="middle" fontSize={15} fill="#f0fdf4" style={SIGN}>EXIT</text>

        {/* Sponsor wall: six big panels painted over the backdrop's blank ones (and its podium, replaced by ours). */}
        <rect x={870} y={27} width={390} height={266} fill="#1a3167" />
        <rect x={1050} y={290} width={60} height={36} fill="#304c7e" />
        {cells.map(({ r, c }, i) => {
          const name = list[i % list.length];
          const x = 876 + c * 131;
          const y = 120 + r * 58;
          const dark = (r + c) % 2 === 0;
          return (
            <g key={i}>
              <rect x={x} y={y} width={125} height={50} rx={3} fill={dark ? "#2563eb" : "#f1f5f9"} stroke={INK} strokeWidth={2.5} />
              <text
                x={x + 62.5}
                y={y + 34}
                textAnchor="middle"
                fontSize={25}
                fill={dark ? "#fde047" : "#1e3a8a"}
                style={SIGN}
                textLength={Math.min(113, name.length * 9.5)}
                lengthAdjust="spacingAndGlyphs"
              >
                {name}
              </text>
            </g>
          );
        })}

        {/* Backstage curtain to LJR Studios */}
        <rect x={1142} y={144} width={76} height={267} fill="#020617" stroke={INK} strokeWidth={3} />
        <path d="M1142 144 h30 q-6 130 -4 267 h-26 z" fill="#991b1b" stroke={INK} strokeWidth={2} />
        <path d="M1218 144 h-30 q6 130 4 267 h26 z" fill="#991b1b" stroke={INK} strokeWidth={2} />
        <path d="M1150 150 q4 120 2 255 M1160 150 q3 120 2 255 M1210 150 q-4 120 -2 255 M1200 150 q-3 120 -2 255" fill="none" stroke="#7f1d1d" strokeWidth={2} />
        <rect x={1138} y={138} width={84} height={12} fill="#facc15" stroke={INK} strokeWidth={1.5} />
      </>
    );
  },

  Foreground: ({ team }) => {
    const bad = team.streak < 0;
    return (
      <g pointerEvents="none">
        {[-26, -12, 0, 12, 26].map((dx, i) => (
          <g key={i}>
            <path d={`M${GM_X + dx * 1.4} 346 Q${GM_X + dx * 1.2} 320 ${GM_X + dx * 0.6 - 14} ${296 + (i % 2) * 6}`} fill="none" stroke={INK} strokeWidth={3} />
            <rect
              x={GM_X + dx * 0.6 - 21}
              y={288 + (i % 2) * 6}
              width={13}
              height={9}
              rx={4}
              fill="#1f2937"
              stroke={INK}
              strokeWidth={1.5}
              transform={`rotate(-25 ${GM_X + dx * 0.6 - 14} ${292 + (i % 2) * 6})`}
            />
          </g>
        ))}
        <path d={`M${GM_X - 76} 340 h152 l-8 14 h-136 z`} fill="#b45309" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
        <path d={`M${GM_X - 68} 354 h136 l-10 ${FLOOR - 354} h-116 z`} fill="#92400e" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
        {/* Team nameplate: the one thing on the podium */}
        <rect x={GM_X - 62} y={362} width={124} height={44} rx={4} fill={bad ? "#7f1d1d" : "#1e3a8a"} stroke={INK} strokeWidth={2.5} />
        <text
          x={GM_X}
          y={393}
          textAnchor="middle"
          fontSize={26}
          fill="#fff"
          style={SIGN}
          textLength={Math.min(112, team.name.length * 10)}
          lengthAdjust="spacingAndGlyphs"
        >
          {team.name.toUpperCase()}
        </text>
      </g>
    );
  },
};

export default room;
