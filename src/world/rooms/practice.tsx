import { cast, gmLook, playerLook } from "../Character";
import type { Beat, Mood, NpcSpec, Player, RoomCtx, RoomDef, Team } from "../types";

const SIGN = { fontFamily: "var(--font-bebas), Impact, sans-serif" } as const;
const INK = "#0f172a";

/* Staging (room units). Core zone is roughly 380-1060. */
const X = { trainer: 360, coach: 470, b0: 562, dummy: 661, b1: 790, gm: 850, fan: 1060 } as const;

const rec = (t: Team) => `${t.wins}-${t.losses}`;

type Tier = "losing" | "winning" | "mid";

/** Everything the room needs, derived purely from ctx. */
function read({ data, team }: RoomCtx) {
  const byRank = [...data.teams].sort((a, b) => a.rank - b.rank);
  const leader = byRank[0];
  // Rival on the tackling dummy: the team one spot above (or, for the leader, the team chasing them).
  const rival = byRank.find((t) => t.rank === team.rank - 1) ?? byRank.find((t) => t.rank === team.rank + 1) ?? team;
  const tier: Tier =
    team.streak < 0 || (team.streak === 0 && team.wins < team.losses)
      ? "losing"
      : team.streak > 0 || team.wins > team.losses
        ? "winning"
        : "mid";
  const starters = team.players.filter((p) => p.starter);
  const ahead = (p: Player) => starters.filter((s) => s.pos === p.pos && s.id !== p.id).map((s) => s.name);
  const pool = team.players.filter((p) => !p.starter && p.pos !== "DEF" && p.pos !== "K");
  const fallback = team.players.filter((p) => p.pos !== "DEF");
  // b0: the bench guy with a real starter blocking him (he names that starter, once). b1: the next bench guy.
  const b0 = pool.find((p) => ahead(p).length) ?? pool[0] ?? fallback[0];
  const b1 = pool.find((p) => p !== b0) ?? fallback.find((p) => p !== b0) ?? b0;
  const mine = data.stories.filter((s) => s.rosterId === team.rosterId);
  const added = [...new Set(mine.flatMap((s) => s.added))].filter((n) => n !== b0?.name && n !== b1?.name);
  const dropped = [...new Set(mine.flatMap((s) => s.dropped))];
  const chaos = team.moves >= 4 && added.length > 0;
  const bottom = byRank[byRank.length - 1];
  // A team to take shots at: the bottom team, or (if we ARE the bottom) the leader.
  const target = bottom.rosterId === team.rosterId ? leader : bottom;
  return { leader, bottom, target, rival, tier, ahead, b0, b1, added, dropped, chaos };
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
  blurb: (ctx) => {
    const { team } = ctx;
    const r = read(ctx);
    return r.tier === "losing"
      ? `${team.name} bench is auditioning for other teams mid-drill. Tap the coach to play 1v1.`
      : r.tier === "winning"
        ? `${team.name} bench is too smug to practice. Coach is about to fix that. Tap him to play 1v1.`
        : `${team.name} practice: nobody can commit to anything, including sprints. Tap the coach to play 1v1.`;
  },

  npcs: (ctx) => {
    const { team } = ctx;
    const r = read(ctx);
    const benchMood: Mood = r.tier === "winning" ? "smug" : r.tier === "losing" ? "panic" : "neutral";
    const out: NpcSpec[] = [
      {
        id: "trainer",
        name: "Trainer Sal",
        role: "Assistant",
        look: cast("janitor"),
        x: X.trainer,
        facing: 1,
        voice: "janitor",
        mood: "sad",
        lines: [
          "Hydrate. The Gatorade is from 2019. Orange doesn't expire, it matures.",
          `Somebody's gonna hit that ${r.rival.manager} dummy and lose. It happens every week.`,
          "I'm the only person on this field who has never been benched. I've also never been started.",
        ],
      },
    ];
    if (r.b0) {
      const a = r.ahead(r.b0);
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
        lines: [
          a.length ? `${a[0]} starts at ${r.b0.pos}. I hold cones. Make it make sense.` : `Nobody even starts at ${r.b0.pos}. They'd rather FLEX than play me.`,
          r.tier === "losing" ? `If anyone from ${r.leader.name} is watching: I'm available.` : "Bench life is beautiful. No tackling, no accountability.",
          `I asked ${team.manager} what I need to do to start. He said "be someone else."`,
        ],
      });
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
        lines: [
          `I hit the ${r.rival.manager} dummy so hard. The dummy won. I respect it.`,
          "Coach says stay ready. I've been ready since August. Nobody's checked.",
          r.tier === "winning" ? "We're winning without me. Which is great. Which is fine. Which is GREAT." : "We're losing without me. Imagine how much we'd lose WITH me. Wait.",
        ],
      });
    }
    out.push(
      {
        id: "fan",
        name: "Fence Guy Ronnie",
        role: "Heckler",
        look: cast("fan"),
        x: X.fan,
        facing: -1,
        voice: "fan",
        mood: r.tier === "losing" ? "angry" : "happy",
        lines: [
          `${rec(team)}! I drove forty minutes to watch you run around a dummy!`,
          `HEY ${team.manager.toUpperCase()}! ${r.leader.manager} doesn't practice and he's first!`,
          "I'm not leaving this fence until somebody tackles that dummy properly.",
        ],
      },
      {
        id: "coach",
        name: "Coach",
        role: "Head Coach",
        look: cast("coach"),
        x: X.coach,
        offstage: true,
        voice: "coach",
        mood: "angry",
        action: "showdown",
        lines: [
          "Think you can coach better? Tap me. One on one. Real rosters.",
          "On the line! Pretend you'll ever play!",
          `${team.manager}, OFF my field!`,
        ],
      },
      {
        id: "gm",
        name: team.manager,
        role: "GM",
        look: gmLook(team),
        x: X.gm,
        offstage: true,
        voice: "gm",
        mood: r.tier === "winning" ? "smug" : r.tier === "losing" ? "sad" : "neutral",
        lines: [
          "I'm just observing. I have notes. They're memes.",
          `If we beat ${r.rival.name} I'm getting that dummy bronzed.`,
          "Coach keeps telling me to get off the field. Respectfully: I pay for the cones.",
        ],
      },
    );
    return out;
  },

  // One continuous loop: it starts and ends with the bench griping on the field, so it can be joined anywhere.
  script: (ctx) => {
    const { team } = ctx;
    const r = read(ctx);
    const b0 = r.b0;
    const a0 = b0 ? r.ahead(b0)[0] : undefined;
    const pos = b0?.pos ?? "bench";
    const mgr = team.manager;
    const rv = r.rival.manager;
    const beats: Beat[] = [];
    const add = (b: Beat) => beats.push(b);

    // The one and only depth-chart gripe, plus the bench trashing their own GM and the rest of the league.
    add({
      who: "b0",
      text: a0
        ? `${a0} starts at ${pos} over me. ${mgr} sets lineups with a dartboard and a blindfold.`
        : `Nobody starts at ${pos} and it's STILL not me. ${mgr} sets lineups with a dartboard.`,
    });
    add({
      who: "b1",
      text:
        r.target.rosterId === r.leader.rosterId
          ? `We're the worst team in the league. ${r.leader.manager} schedules us as a bye week.`
          : `Could be worse. Could be on ${r.target.name}. Their bench has a GoFundMe.`,
    });
    add({ who: "trainer", text: "Coach is coming. Everybody look like football players." });

    if (r.chaos) {
      // Premise (4+ moves this week): the GM churned the roster so hard the coach doesn't know anyone's name.
      add({ who: "coach", do: "enter", to: X.coach, fx: "quake", text: `${r.added[0]}! On the line!` });
      add({ who: "b0", do: "shake", text: `I'm ${b0?.name}. ${r.added[0]} got here this week. ${mgr} adds guys like he's panic-shopping.` });
    } else if (r.tier === "losing") {
      // Premise (losing): coach thinks one brutal drill fixes the skid; the bench is auditioning for other teams.
      add({ who: "coach", do: "enter", to: X.coach, fx: "quake", text: team.streak < -1 ? `${-team.streak} STRAIGHT LOSSES! EVERYBODY ON THE LINE!` : "WE ARE LOSING! EVERYBODY ON THE LINE!" });
      add({ who: "b1", do: "jump", text: `Coach, is anyone from ${r.leader.name} watching? Asking for me.` });
    } else if (r.tier === "winning") {
      // Premise (winning): the bench is too smug to practice, so coach tries to humble them. The drill humbles everyone.
      add({ who: "coach", do: "enter", to: X.coach, fx: "quake", text: "Winning made you SOFT! On the line!" });
      add({ who: "b1", do: "cheer", text: `We're winning in SPITE of ${mgr}, Coach. Practice is for teams with a real GM.` });
    } else {
      // Premise (dead average): coach demands they commit to SOMETHING and nobody can.
      add({ who: "coach", do: "enter", to: X.coach, fx: "quake", text: "Not good enough to brag, not bad enough to blow up! PICK ONE!" });
      add({ who: "b1", do: "shake", text: "I pick... medium? Like our GM?" });
    }

    add({ who: "coach", text: `Sprints! Then hit the dummy. It's got ${rv}'s face on it.` });
    add({ who: "b1", do: "run", to: X.dummy - 18, text: r.tier === "winning" ? "Watch this. I'm unstoppable!" : "This one's for my next contract!" });
    add({ who: "b1", do: "fall", fx: "quake", pause: 500 });
    add({ who: "trainer", text: "...He's down, Coach." });
    add({ who: "coach", text: r.tier === "winning" ? "Leave him. Winners don't need medical." : "Leave him. That dummy is the only thing here with a winning streak." });

    // The quit.
    add({
      who: "b0",
      do: "exit",
      text:
        r.tier === "losing"
          ? `I'm walking to ${r.leader.manager}'s practice. At least his GM can read.`
          : r.dropped[0]
            ? `I'm out. ${mgr} cut ${r.dropped[0]} this week. I'm leaving before he gets to me.`
            : `I'm out. I'm going to stand near the starters and absorb it.`,
    });

    // The manager's suggestion, and his punishment.
    add({ who: "gm", do: "enter", to: X.gm, text: "Guys. Idea. What if we just start ALL of them?" });
    add({ who: "coach", do: "fight", with: "gm", fx: "quake", text: "THAT'S for the waiver wire!" });
    add({ who: "b1", do: "getup", text: "Did we win?" });
    add({
      who: "fan",
      do: r.tier === "losing" ? "jump" : "cheer",
      text:
        r.tier === "losing"
          ? "Best hit this team's made all year and it was on its own GM!"
          : r.tier === "winning"
            ? "Coach just beat the GM's ass! I LOVE THIS TEAM!"
            : "Finally! Somebody on this team hit SOMETHING!",
    });

    // Reset the field so the loop flows back into the first beat.
    add({ who: "coach", do: "exit", text: "Same time tomorrow. Somebody buy a new dummy." });
    add({ who: "gm", do: "getup" });
    add({ who: "gm", do: "exit", text: "I'm posting this in the group chat as a win." });
    add({ who: "b1", do: "walk", to: X.b1 });
    add({
      who: "b0",
      do: "enter",
      to: X.b0,
      text: r.tier === "losing" ? `${r.leader.manager} said no. Said I'm "a ${mgr} guy." I don\'t know what that means and I\'m scared.` : "They wouldn't let me in. Apparently I'm \"bench energy.\"",
    });

    const present = new Set(room.npcs(ctx).map((n) => n.id));
    return beats.filter((b) => present.has(b.who) && (!b.with || present.has(b.with)));
  },

  Background: (ctx) => {
    const { team } = ctx;
    const { rival } = read(ctx);
    const days = team.streak !== 0 ? Math.abs(team.streak) * 7 : team.wins + team.losses;
    const title = team.streak < 0 ? ["DAYS SINCE", "A WIN"] : team.streak > 0 ? ["DAYS SINCE", "A LOSS"] : ["WEEKS OF", "MEH"];
    const name = rival.manager.length > 12 ? `${rival.manager.slice(0, 11)}.` : rival.manager;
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
              {days}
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
          <rect x={fx - 52} y={fy + 32} width={104} height={30} rx={3} fill="#fef08a" stroke={INK} strokeWidth={2.5} transform={`rotate(-4 ${fx} ${fy + 47})`} />
          <text x={fx} y={fy + 56} textAnchor="middle" fontSize={24} fill={INK} style={SIGN} transform={`rotate(-4 ${fx} ${fy + 47})`}>
            {name}
          </text>
        </g>
      </>
    );
  },
};

export default room;
