import { cast, gmLook, playerLook } from "../Character";
import type { Beat, Mood, NpcSpec, Player, RoomCtx, RoomDef } from "../types";

const SIGN = { fontFamily: "var(--font-bebas), Impact, sans-serif" } as const;
const INK = "#0f172a";

/* Staging (room units). Core zone is roughly 360-1060. The coach lives at 250 (always on stage, so he can always be
   tapped for 1v1) and storms over to his mark at 470. The dummy's name plate spans about 596-726, so nobody idles
   between 600 and 730: the agent and anyone "studying" the dummy stand at ~762, b1 at 845. The GM walks on at 950
   (1000 in MID) and the fan stands at 1125, so whoever flattens the GM drops him clear of the fan and the bench. */
const X = { trainer: 360, coachHome: 250, coach: 470, b0: 560, dummy: 661, agent: 762, b1: 845, gm: 950, fan: 1125 } as const;

type Variant = "chaos" | "losing" | "winning" | "mid";

/** "Chris Rodriguez Jr." -> "Chris Rodriguez Jr", so a name never ends in a double period or "Jr.?". */
const nm = (name: string) => name.replace(/\.+$/, "");

/** Everything the room needs, derived purely from ctx. */
function read({ data, team }: RoomCtx) {
  const byRank = [...data.teams].sort((a, b) => a.rank - b.rank);
  const leader = byRank[0];
  // Rival on the tackling dummy: the team one spot above (or, for the leader, the team chasing them).
  const rival = byRank.find((t) => t.rank === team.rank - 1) ?? byRank.find((t) => t.rank === team.rank + 1) ?? team;
  // Record decides the tier; the streak only modifies it. A winning record on a skid is a choke (LOSING scene),
  // a losing record on a heater is a dead-cat bounce (MID scene).
  const winRec = team.wins > team.losses;
  const loseRec = team.wins < team.losses;
  const choke = winRec && team.streak < 0;
  const bounce = loseRec && team.streak > 0;
  const tier: Variant = winRec ? (choke ? "losing" : "winning") : loseRec && !bounce ? "losing" : "mid";
  const starters = team.players.filter((p) => p.starter);
  const ahead = (p: Player) => starters.filter((s) => s.pos === p.pos && s.id !== p.id).map((s) => s.name);
  const pool = team.players.filter((p) => !p.starter && p.pos !== "DEF" && p.pos !== "K");
  const fallback = team.players.filter((p) => p.pos !== "DEF");
  // b0: the bench guy with a real starter blocking him (he names that starter). b1: the next bench guy.
  const b0: Player | undefined = pool.find((p) => ahead(p).length) ?? pool[0] ?? fallback[0];
  const b1: Player | undefined = pool.find((p) => p !== b0) ?? fallback.find((p) => p !== b0) ?? b0;
  const a0: string | undefined = b0 ? ahead(b0)[0] : undefined;
  const mine = data.stories.filter((s) => s.rosterId === team.rosterId);
  const allAdded = new Set(mine.flatMap((s) => s.added));
  const added = [...allAdded].filter((n) => n !== b0?.name && n !== b1?.name);
  const dropped = [...new Set(mine.flatMap((s) => s.dropped))].filter((n) => n !== b0?.name && n !== b1?.name);
  // A guy this team both added and dropped inside the window: the only honest "cut before he unpacked" joke.
  const quickCut = dropped.find((n) => allAdded.has(n));
  const variant: Variant = team.moves >= 4 && added.length > 0 ? "chaos" : tier;
  const bottom = byRank[byRank.length - 1];
  // A team to take shots at: the bottom team, or (if we ARE the bottom) the leader.
  const target = bottom.rosterId === team.rosterId ? leader : bottom;
  // The team the bench wants to be traded to. If we ARE first, that's the rival instead of ourselves.
  const suitor = leader.rosterId === team.rosterId ? rival : leader;
  return { leader, target, rival, suitor, variant, choke, bounce, b0, b1, a0, added, dropped, quickCut };
}

/** Tappable lines per character, per variant. Coach's first line advertises the 1v1 mini-game. */
function linesFor(ctx: RoomCtx) {
  const { team } = ctx;
  const r = read(ctx);
  const mgr = team.manager;
  const rv = r.rival.manager;
  const tg = r.target.manager;
  const ld = r.suitor.manager;
  const st = r.a0 ? nm(r.a0) : undefined;
  const added = r.added[0] ? nm(r.added[0]) : undefined;
  const dropped = r.dropped[0] ? nm(r.dropped[0]) : undefined;
  const qc = r.quickCut ? nm(r.quickCut) : undefined;
  const pitch = "Think you can coach this shit better? Tap me. One on one, real rosters.";
  switch (r.variant) {
    case "chaos":
      return {
        trainer: [
          qc ? `I made ${qc} a nametag. He got cut before the laminator warmed up.` : `Every time I finish a nametag, ${mgr} cuts the guy.`,
          "He tried to waive me. I'm staff. It still kind of hurt.",
          "I don't learn names anymore. I learn shoe sizes.",
        ],
        b0: [
          dropped ? `I've outlasted ${dropped} on this roster. In ${mgr}'s house, that's tenure.` : `I've outlasted half this roster. In ${mgr}'s house, that's tenure.`,
          `${mgr} treats the waiver wire like a slot machine.`,
          "Every time his phone buzzes, I hide behind the dummy.",
        ],
        b1: ["I sleep in my pads in case I'm gone by morning.", `Is ${added} real? Has anyone touched him?`, "I unpacked once. Huge fucking mistake."],
        fan: [
          qc ? `I bought a ${qc} jersey this week. It's already vintage!` : `I stopped buying jerseys. ${mgr} cuts the guy before it ships!`,
          `${mgr}! PUT THE PHONE DOWN!`,
          "This isn't a roster, it's a revolving door with cleats!",
        ],
        coach: [pitch, "I don't know who any of you are, and that's on HIM.", "The dummy is my best player. It shows up and it doesn't get cut."],
        gm: ["It's not churn, it's aggressive optimization.", "I've got a guy. I've always got a guy. Then I cut the guy.", "One more claim. Just one. Then I'll stop."],
        agent: [],
      };
    case "losing":
      return {
        trainer: [
          "Waiver first, then the dummy. I don't make the rules. I laminate them.",
          "The dummy's undefeated. It has better representation than you.",
          r.choke ? "We were good a month ago. I have the photos. Nobody believes me." : "I've started icing the GM's phone. Preventative.",
        ],
        b0: [
          `If anyone from ${ld}'s team is watching: I'm available, and I'm cheap.`,
          st ? `${mgr} benched me for ${st}. That's not a choice, that's a cry for help.` : `${mgr} benched me for NOBODY. That's not a choice, that's a cry for help.`,
          `${mgr} says stay ready. For what, the funeral?`,
        ],
        b1: [
          "Losing without me is honestly impressive. Imagine what we'd lose WITH me.",
          `I hit the ${rv} dummy. The dummy won. I'm not okay.`,
          `${mgr} sets lineups like he's losing a bet.`,
        ],
        fan: [
          `I drove forty minutes to watch ${mgr}'s team lose to a dummy!`,
          r.suitor.rosterId === r.leader.rosterId ? `HEY ${mgr}! ${ld} doesn't practice and he's FIRST!` : `HEY ${mgr}! ${ld} doesn't practice and he's right behind you!`,
          "I've seen smarter roster moves at a fucking yard sale!",
        ],
        coach: [pitch, "On the line! Pretend you'll ever play!", `${mgr}, get the fuck off my field.`],
        gm: ["I'm just observing. My notes are memes.", "We're unlucky. I have a spreadsheet.", "Respectfully, I pay for the cones."],
        agent: ["I represent this whole bench. My commission is a rounding error.", "I'm working the phones. The phones are not working me back.", "Ten percent of nothing is my favorite number."],
      };
    case "winning":
      return {
        trainer: ["Nobody drinks my Gatorade. That's how I know we're winning.", "I iced the coach. He's fine. He thinks it's September.", `${mgr} took credit for the weather this morning.`],
        b0: [
          st ? `${st} gets the glory. I get the vibes. Vibes win.` : "The starters get the glory. I get the vibes. Vibes win.",
          `${mgr} didn't build this. He just failed to ruin it.`,
          "Bench life: no tackling, no accountability, still smug.",
        ],
        b1: [
          "I didn't play, but I sat with a LOT of intensity.",
          `We win, it's the players. We lose, it's ${mgr}. That's the system.`,
          "We're winning without me. Which is great. Which is fine. Which is GREAT.",
        ],
        fan: ["I LOVE THIS TEAM! I TOLERATE THE GM!", `HEY ${tg}! THIS BENCH WOULD BEAT YOUR STARTERS!`, `${rv}! You're next, ya bum!`],
        coach: [pitch, `Prove it's not just ${mgr}'s dumb luck.`, "The dummy is the only one here who works this hard."],
        gm: ["I'd like to thank myself.", "I don't set lineups. I curate them.", `If we beat ${rv} I'm getting that dummy bronzed.`],
        agent: [],
      };
    default:
      return {
        trainer: [
          r.bounce ? "Two wins and they want a parade. I'm keeping the receipt on the confetti." : "The trophy says Most Improved. I may have to engrave 'Present.'",
          "We're so average the Gatorade is room temperature.",
          "If nothing changes by Sunday, I'm giving it to the cones.",
        ],
        b0: [
          r.bounce ? "We finally won some and the whole bench is suspicious. Like finding a twenty in a dumpster." : "We're not bad. We're not good. We're the fucking hold music.",
          `I'd demand a trade, but ${mgr} would have to make a decision.`,
          `${mgr} isn't building or rebuilding. He's just... standing.`,
        ],
        b1: [
          r.bounce ? `Nobody say "streak" out loud. ${mgr} will hear it and start setting lineups.` : "Our ceiling and our floor are the same thing.",
          `I'm sixty percent in on this team. Same as ${mgr}.`,
          r.rival.rank < team.rank ? `${rv} is one spot up. Might as well be the moon.` : `${rv} is one spot down. Might as well be the moon.`,
        ],
        fan: [
          "DO SOMETHING! WIN! LOSE! SET SOMETHING ON FIRE!",
          `${mgr}! My coleslaw has more spice than your roster moves!`,
          "I'm not leaving this fence till somebody commits to anything.",
        ],
        coach: [pitch, r.bounce ? "A hot streak with a losing record is just a fever." : "Medium is not a game plan!", `${mgr}, OFF my field. Or on it. PICK.`],
        gm: ["I'm weighing my options. All of them. Forever.", "Standing pat is a strategy. I read that somewhere.", "I'll make a move when the time is right. The time is never."],
        agent: [],
      };
  }
}

const room: RoomDef = {
  id: "practice",
  name: "Practice Field",
  width: 1260,
  floorY: 468,
  spawnX: 300,
  charScale: 0.82,
  doors: [
    { x: 95, to: "hub", label: "Main Street" },
    { x: 1190, to: "stadium", label: "The Stadium" },
  ],
  // The manager's name, not the team name: one team name is a crude joke and must not run into the sentence.
  blurb: (ctx) => {
    const mgr = ctx.team.manager;
    const r = read(ctx);
    const tap = "Tap the coach to play 1v1.";
    return r.variant === "chaos"
      ? `${mgr}'s roster churns so fast the coach is starting the tackling dummy. ${tap}`
      : r.variant === "losing"
        ? r.choke
          ? `${mgr}'s bench is choking a winning record and auditioning for other teams mid-drill. ${tap}`
          : `${mgr}'s bench is auditioning for other teams mid-drill. ${tap}`
        : r.variant === "winning"
          ? `${mgr}'s bench is too smug to practice. Coach is about to fix that. ${tap}`
          : r.bounce
            ? `${mgr}'s team is on a heater nobody trusts, and the coach wants answers. ${tap}`
            : `${mgr}'s practice: nobody can commit to anything, including sprints. ${tap}`;
  },

  npcs: (ctx) => {
    const { team } = ctx;
    const r = read(ctx);
    const L = linesFor(ctx);
    const winning = r.variant === "winning";
    const losing = r.variant === "losing";
    const benchMood: Mood = winning ? "smug" : losing || r.variant === "chaos" ? "panic" : "neutral";
    const out: NpcSpec[] = [
      { id: "trainer", name: "Trainer Sal", role: "Assistant", look: cast("janitor"), x: X.trainer, facing: 1, voice: "janitor", mood: "sad", lines: L.trainer },
      // Always on stage (not offstage) so explore-mode visitors can always find him for the 1v1.
      { id: "coach", name: "Coach", role: "Head Coach", look: cast("coach"), x: X.coachHome, facing: 1, voice: "coach", mood: "angry", action: "showdown", lines: L.coach },
    ];
    if (r.b0) {
      out.push({
        id: "b0",
        name: r.b0.name,
        role: `Bench ${r.b0.pos}`,
        look: playerLook(r.b0, team),
        x: X.b0,
        facing: -1,
        scale: 0.97,
        voice: "player",
        mood: benchMood,
        lines: L.b0,
      });
      // Only the losing bench has representation.
      if (losing) {
        out.push({
          id: "agent",
          name: `Marty, ${r.b0.name}'s Agent`,
          role: "Agent",
          look: cast("agent"),
          x: X.agent,
          facing: -1,
          offstage: true,
          voice: "commish",
          mood: "smug",
          lines: L.agent,
        });
      }
    }
    if (r.b1 && r.b1 !== r.b0) {
      out.push({
        id: "b1",
        name: r.b1.name,
        role: `Bench ${r.b1.pos}`,
        look: playerLook(r.b1, team),
        x: X.b1,
        facing: -1,
        scale: 1.01,
        voice: "player",
        mood: benchMood,
        lines: L.b1,
      });
    }
    out.push(
      { id: "fan", name: "Fence Guy Ronnie", role: "Heckler", look: cast("fan"), x: X.fan, facing: -1, voice: "fan", mood: losing ? "angry" : "happy", lines: L.fan },
      {
        id: "gm",
        name: team.manager,
        role: "GM",
        look: gmLook(team),
        x: r.variant === "mid" ? 1000 : X.gm,
        offstage: true,
        voice: "gm",
        mood: winning ? "smug" : losing ? "sad" : "neutral",
        lines: L.gm,
      },
    );
    return out;
  },

  // One continuous loop joined at any point: no greeting, no sign-off. The engine puts everyone back on their marks
  // (and walks the GM/agent off) between loops, so no beat is spent walking home.
  script: (ctx) => {
    const { team } = ctx;
    const r = read(ctx);
    const mgr = team.manager;
    const rv = r.rival.manager;
    const tg = r.target.manager;
    const st = r.a0 ? nm(r.a0) : undefined;
    const pos = r.b0?.pos ?? "bench";
    const b0 = nm(r.b0?.name ?? "");
    const b1 = nm(r.b1?.name ?? "");
    const streak = Math.abs(team.streak);
    const beats: Beat[] = [];
    const add = (...b: Beat[]) => beats.push(...b);

    if (r.variant === "chaos") {
      // Premise: the GM churns the roster so hard the coach mistakes the rival-faced dummy for the newest signing and
      // starts it. The bench guy who charges it to win his job back gets flattened by it; the GM gets flattened by b0.
      const a = nm(r.added[0] ?? "");
      const ahead = r.rival.rank < team.rank;
      const sm = r.suitor.manager;
      const fanShot =
        r.suitor.moves < team.moves
          ? r.suitor.rosterId === r.leader.rosterId
            ? `${sm} barely touches his roster and he's FIRST, dumbass!`
            : `${sm} barely touches his roster and he's right behind you, dumbass!`
          : `Even ${sm} thinks you're overdoing it, and he's a fucking lunatic!`;
      add(
        { who: "b0", text: `${mgr} made ${team.moves} moves this week. None of them involved playing me.` },
        { who: "coach", do: "run", to: X.coach, fx: "quake", text: `${a}! Where the fuck is ${a}? ON THE LINE!` },
        { who: "coach", do: "walk", to: X.agent, text: `Move, ${b1}. There's our new guy. Strong. Quiet. Never asks for touches.` },
        { who: "trainer", text: `That's the dummy, Coach. It's got ${rv}'s face on it.` },
        { who: "b1", do: "run", to: X.dummy + 40, text: `I'm not losing my job to ${rv}'s FACE!` },
        { who: "b1", do: "fall", fx: "quake", pause: 600 },
        { who: "b1", text: ahead ? `Even ${rv}'s DUMMY is better than us.` : `Lost my job to ${rv}'s face. And he's BEHIND us.` },
        { who: "gm", do: "enter", to: X.gm, text: `Waivers cleared! I picked up the dummy. ${b0}, you're cut.` },
        { who: "b0", do: "fight", with: "gm", fx: "quake", text: "Cut THIS, you waiver-addicted fuck!" },
        { who: "fan", do: "jump", text: fanShot },
        { who: "coach", do: "walk", to: X.coachHome, text: "Nobody touch my starter." },
        { who: "trainer", text: `He's dating the dummy now. Write that down, ${mgr}.` },
      );
    } else if (r.variant === "losing") {
      // Premise: the bench is trying to get traded mid-drill through a sleazy agent, and the coach takes the skid out
      // on the GM. (Choke: same, but the record is still winning and everyone remembers being good.)
      const ld = r.suitor.manager;
      add(
        {
          who: "b0",
          text: r.choke
            ? st
              ? `We were cruising till ${mgr} kept starting ${st} over me. Now look at us.`
              : `We were cruising till ${mgr} touched the lineup. Now look at us.`
            : st
              ? `${st} starts at ${pos} over me. ${mgr} sets lineups with his ass.`
              : `Nobody starts at ${pos} and it's STILL not me. ${mgr} sets lineups with his ass.`,
        },
        { who: "agent", do: "enter", to: X.agent, text: `${b0}, babe. Got ${ld} on the line. He asked who the fuck you are.` },
        { who: "b0", do: "jump", text: `Tell him I've always been one of ${ld}'s guys. Since lunch.` },
        {
          who: "coach",
          do: "run",
          to: X.coach,
          fx: "quake",
          text: r.choke
            ? `${streak} STRAIGHT! You were GOOD! Hit the ${rv} dummy and remember how!`
            : streak > 1
              ? `${streak} STRAIGHT! Hit the ${rv} dummy! Make it fucking personal!`
              : `WE ARE LOSING! Hit the ${rv} dummy! Make it fucking personal!`,
        },
        { who: "b1", do: "run", to: X.dummy + 40, text: `This one's for my audition tape, ${ld}!` },
        { who: "b1", do: "fall", fx: "quake", pause: 700 },
        { who: "gm", do: "enter", to: X.gm, text: `${streak > 1 ? `${streak} straight? ` : ""}Relax, boys. I've got a guy on waivers.` },
        { who: "coach", do: "fight", with: "gm", fx: "quake", text: "That's for every lineup since September, asshole." },
        { who: "fan", do: "jump", text: "Best hit this team's made all year, and it was on its own GM!" },
        { who: "agent", do: "exit", text: `Update: ${ld} passed. Says you're one of ${mgr}'s guys. Lose my number.` },
        { who: "coach", do: "walk", to: X.coachHome, text: "Somebody find me a dummy that loses." },
        { who: "gm", do: "getup", text: "For the record, I let him win. Posting it as team bonding." },
      );
    } else if (r.variant === "winning") {
      // Premise: the bench takes credit for wins it never played in. The coach tries to humble them and humbles himself
      // on the dummy. When the GM claims the credit (even for the coach's tackle), the bench beats the shit out of him.
      const targetIsLeader = r.target.rosterId === r.leader.rosterId;
      add(
        {
          who: "b0",
          text: st ? `${st} starts at ${pos} over me. We're winning, so I'm taking partial credit. Spiritually.` : `Nobody starts at ${pos} and we STILL win. Frankly, that's me.`,
        },
        { who: "coach", do: "run", to: X.coach, fx: "quake", text: `Winning made you SOFT! You're living off ${mgr}'s dumb fucking luck!` },
        { who: "b1", do: "cheer", text: "Practice is for teams with a bad GM, Coach. Wait. Shit. We have one." },
        { who: "coach", do: "run", to: X.dummy - 46, text: `Watch how a man hits ${rv}. Low, mean, and...` },
        { who: "coach", do: "fall", fx: "quake", pause: 800 },
        { who: "trainer", text: `Coach is down. Nobody tell ${mgr}, he'll take credit for the tackle.` },
        { who: "gm", do: "enter", to: X.gm, text: "Great week, boys. That tackle? Mine. Everything you see here? Me." },
        { who: "b1", do: "fight", with: "gm", fx: "quake", text: "You built a BENCH, dipshit, and I'm ON it!" },
        {
          who: "fan",
          do: "cheer",
          text: targetIsLeader ? `HEY ${tg}! Our bench beats up its own GM! Bet yours can't!` : `HEY ${tg}! Our bench beat up our GM and we're STILL better than you!`,
        },
        { who: "coach", do: "getup", text: "Who let the bench hit somebody? That's a starter's job." },
        { who: "b0", do: "walk", to: X.gm + 40, text: `Look at that. Finally ${mgr}'s the one on the bench.` },
      );
    } else {
      // Premise: the coach demands someone commit to ANYTHING (or, on a dead-cat bounce, admit whether they're good or
      // shit). Nobody can, and the only person who commits is the fan, who jumps the fence to flatten the GM.
      add(
        {
          who: "b0",
          text: r.bounce
            ? `${streak} straight wins and nobody here trusts it. It's a dead-cat bounce and ${mgr}'s the cat.`
            : st
              ? `${st} starts at ${pos} over me. Not great, not terrible. Like everything ${mgr} does.`
              : `Nobody starts at ${pos}. ${mgr} can't commit to a fucking flex.`,
        },
        {
          who: "trainer",
          text: r.bounce
            ? "They want Most Improved. We're still under .500. I'm not engraving shit yet."
            : "I have to give out Most Improved. Nobody improved. Nobody got worse. I'm in hell.",
        },
        {
          who: "coach",
          do: "run",
          to: X.coach,
          fx: "quake",
          text: r.bounce ? "A win streak with a losing record! Are you good or shit?! PICK ONE, GODDAMMIT!" : "Not good enough to brag, not bad enough to blow up! PICK ONE, GODDAMMIT!",
        },
        { who: "b1", do: "shake", text: "I pick... medium? Like our GM?" },
        { who: "coach", text: `Hit the dummy. It's ${rv}. Hit it like you have an opinion.` },
        { who: "b0", do: "run", to: X.dummy - 46, text: "I have a pretty strong opinion!" },
        { who: "b0", do: "fall", fx: "quake", pause: 700 },
        { who: "gm", do: "enter", to: 1000, text: r.bounce ? "Hot streak, boys. So I'm changing nothing. Ever again." : "Big move, guys. I'm keeping everything exactly the same." },
        { who: "fan", do: "fight", with: "gm", fx: "quake", text: "Keep THIS the same, you indecisive motherfucker!" },
        { who: "coach", do: "cheer", text: "FINALLY! Somebody here committed to something, and he paid for parking!" },
        { who: "trainer", text: "Most Improved goes to the GM. Went from standing to lying down." },
        { who: "gm", do: "getup", text: "I want everyone to know I'm undecided on how I feel about that." },
      );
    }

    const present = new Set(room.npcs(ctx).map((n) => n.id));
    return beats.filter((b) => present.has(b.who) && (!b.with || present.has(b.with)));
  },

  Background: (ctx) => {
    const { team } = ctx;
    const { rival } = read(ctx);
    // Real streak, honest wording. Streak 0 only happens before week 1 results, so show the record then.
    const big = team.streak !== 0 ? String(Math.abs(team.streak)) : `${team.wins}-${team.losses}`;
    const title = team.streak < 0 ? ["LOSSES", "IN A ROW"] : team.streak > 0 ? ["WINS", "IN A ROW"] : ["RECORD", "SO FAR"];
    // Plate sized to the full username; long names are squeezed a little rather than cut.
    const name = rival.manager;
    const plateW = Math.min(136, name.length * 11 + 20);
    const squeeze = name.length * 9.6 > plateW - 16;
    const clip = `practice-rival-${rival.rosterId}`;
    const fx = X.dummy;
    const fy = 252;
    return (
      <>
        <image href="/art/practice.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />

        {/* Hero sign hanging from the filming tower */}
        <g transform="translate(930 124)">
          <line x1={20} y1={-4} x2={20} y2={6} stroke={INK} strokeWidth={3} />
          <line x1={140} y1={-4} x2={140} y2={6} stroke={INK} strokeWidth={3} />
          <g className="wobble">
            <rect x={0} y={4} width={160} height={118} rx={4} fill="#fefce8" stroke={INK} strokeWidth={4} />
            <text x={80} y={32} textAnchor="middle" fontSize={24} fill={INK} style={SIGN}>{title[0]}</text>
            <text x={80} y={56} textAnchor="middle" fontSize={24} fill={INK} style={SIGN}>{title[1]}</text>
            <rect x={38} y={64} width={84} height={50} rx={3} fill="#111827" />
            <text x={80} y={106} textAnchor="middle" fontSize={46} fill={team.streak < 0 ? "#f87171" : "#4ade80"} style={SIGN} className="blink">
              {big}
            </text>
          </g>
        </g>

        {/* The tackling dummy wearing the face of the team next door in the standings */}
        <g>
          <clipPath id={clip}>
            <circle cx={fx} cy={fy} r={26} />
          </clipPath>
          <circle cx={fx} cy={fy} r={26} fill="#f1f5f9" />
          {rival.avatar ? (
            <image href={rival.avatar} x={fx - 26} y={fy - 26} width={52} height={52} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clip})`} />
          ) : (
            <text x={fx} y={fy + 9} textAnchor="middle" fontSize={26} fill={INK} style={SIGN}>{rival.manager.slice(0, 2).toUpperCase()}</text>
          )}
          <circle cx={fx} cy={fy} r={26} fill="none" stroke={INK} strokeWidth={3} />
          <rect x={fx - 16} y={fy - 30} width={32} height={7} fill="#d6d3d1" opacity={0.9} transform={`rotate(-14 ${fx} ${fy - 27})`} />
          <rect x={fx - plateW / 2} y={fy + 32} width={plateW} height={30} rx={3} fill="#fef08a" stroke={INK} strokeWidth={2.5} transform={`rotate(-4 ${fx} ${fy + 47})`} />
          <text
            x={fx}
            y={fy + 55}
            textAnchor="middle"
            fontSize={22}
            fill={INK}
            style={SIGN}
            transform={`rotate(-4 ${fx} ${fy + 47})`}
            {...(squeeze ? { textLength: plateW - 16, lengthAdjust: "spacingAndGlyphs" as const } : {})}
          >
            {name}
          </text>
        </g>
      </>
    );
  },
};

export default room;
