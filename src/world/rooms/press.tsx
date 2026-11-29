import "./press.css";
import { cast, gmLook, playerLook } from "../Character";
import type { NpcSpec, Player, RoomCtx, RoomDef, Team } from "../types";

const FLOOR = 478;
const GM_X = 1040;
const SIGN = { fontFamily: "var(--font-bebas), Impact, sans-serif" } as const;
const INK = "#0f172a";

type Mode = "freefall" | "losing" | "rolling" | "winning" | "flat";

const rec = (t: Team) => `${t.wins}-${t.losses}`;
const ord = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
};
const uniq = (xs: string[]) => xs.filter((x, i) => xs.indexOf(x) === i);

/** Everything the press pack can throw at the followed team, all from real data. */
function facts({ data, team }: RoomCtx) {
  const n = data.teams.length;
  const byRank = [...data.teams].sort((a, b) => a.rank - b.rank);
  const leader = byRank[0];
  const second = byRank[1] ?? leader;
  const bottom = byRank[n - 1];
  const above = byRank.find((t) => t.rank === team.rank - 1);
  const below = byRank.find((t) => t.rank === team.rank + 1);
  const stories = data.stories.filter((s) => s.rosterId === team.rosterId);
  const added = uniq(stories.flatMap((s) => s.added));
  const dropped = uniq(stories.flatMap((s) => s.dropped));
  const flip = stories.find((s) => s.headline.includes("after signing him") && s.dropped.length);
  const W = Math.max(0, team.streak);
  const L = Math.max(0, -team.streak);
  const mode: Mode =
    team.streak <= -5 ? "freefall" : team.streak <= -2 ? "losing" : team.streak >= 5 ? "rolling" : team.streak >= 2 ? "winning" : "flat";
  const churn = team.moves >= 4 || stories.length >= 4;
  const idle = team.moves === 0 && stories.length === 0;
  const pos = team.rank === 1 ? "top" : team.rank === n ? "bottom" : team.rank <= 3 ? "contender" : team.rank >= n - 2 ? "basement" : "mid";
  // The player who shows up at the presser: newest signing still on the roster, else a forgotten benchwarmer.
  const real = team.players.filter((p) => p.pos !== "DEF");
  const fresh = added.map((name) => real.find((p) => p.name === name)).find(Boolean) as Player | undefined;
  const bench = real.filter((p) => !p.starter);
  const guy = fresh ?? bench[team.rosterId % Math.max(1, bench.length)] ?? real[0];
  return { n, leader, second, bottom, above, below, stories, added, dropped, flip, W, L, mode, churn, idle, pos, guy, isNew: !!fresh };
}

function sponsors(ctx: RoomCtx): string[] {
  const { mode, pos, churn, idle } = facts(ctx);
  const base: Record<Mode, string[]> = {
    freefall: ["SKIP TOWN MOVERS", "SUE-4-LESS LAW", "LAST CHANCE PAWN", "BOX & FLEE STORAGE"],
    losing: ["COPE BREWING CO.", "DISCOUNT TISSUES", "ANTACID KING", "MAYBE NEXT YEAR TOURS"],
    rolling: ["GOLDEN YACHTS", "SMUG WATCH CO.", "BRONZE STATUE GUYS", "CHAMPAGNE DEPOT"],
    winning: ["BANDWAGON TOURS", "HYPE JUICE", "VICTORY LAP AUTO", "EGO INFLATABLES"],
    flat: ["BEIGE PAINT CO.", "MID MATTRESS", "OKAY-ISH INSURANCE", "TAP WATER INC."],
  };
  const extra: string[] = [];
  if (pos === "top") extra.push("LUXURY YACHT DEALER");
  if (pos === "bottom") extra.push("BASEMENT WATERPROOFING");
  if (churn) extra.push("REVOLVING DOOR INC.");
  if (idle) extra.push("SNOOZE BUTTON BEDS");
  return [...extra, ...base[mode]].slice(0, 5);
}

const room: RoomDef = {
  id: "press",
  name: "Press Room",
  width: 1260,
  floorY: FLOOR,
  spawnX: 625,
  doors: [
    { x: 88, to: "hub", label: "Main Street" },
    { x: 1180, to: "studio", label: "LJR Studios" },
  ],
  blurb: (ctx) => {
    const { team } = ctx;
    const f = facts(ctx);
    if (f.mode === "freefall") return `${team.manager} is at the podium explaining ${f.L} straight losses. Someone just threw a chair.`;
    if (f.mode === "losing") return `${team.manager} is dodging questions about a ${f.L}-game skid. Badly.`;
    if (f.mode === "rolling") return `${team.manager} is taking a victory lap at the podium after ${f.W} straight wins. Unbearable.`;
    if (f.mode === "winning") return `${team.manager} won ${f.W} straight and called a press conference about it.`;
    if (f.churn) return `${team.manager} is being grilled about ${team.moves} roster moves in a week.`;
    return `${team.manager} is at the podium defending a ${rec(team)} season. Nobody is buying it.`;
  },

  npcs: (ctx) => {
    const { team } = ctx;
    const f = facts(ctx);
    const M = team.manager;
    const R = rec(team);
    const bad = f.mode === "freefall" || f.mode === "losing";
    const good = f.mode === "rolling" || f.mode === "winning";
    const a1 = f.added[0];
    const d1 = f.dropped[0];

    const npcs: NpcSpec[] = [
      {
        id: "rick",
        name: "Rick",
        role: "Heckler",
        look: cast("rick"),
        x: 190,
        scale: 0.95,
        mood: "angry",
        behavior: "wander",
        range: 55,
        speed: 55,
        voice: "rick",
        lines: [
          bad ? `${f.L} STRAIGHT LOSSES AND YOU'RE WEARING A TIE? READ THE ROOM, ${M}!` : good ? `${f.W} IN A ROW? AGAINST WHO? THE PRACTICE SQUAD?` : `${R}! A ${R} TEAM HOLDING A PRESS CONFERENCE! WHAT'S NEXT, A PARADE FOR A TIE?`,
          `I don't have a press pass. I have a VOICE.`,
          f.idle ? `Zero moves! The waiver wire is FREE, you cheap son of a bitch!` : f.churn ? `${team.moves} moves in a week! It's a roster, not a fucking Airbnb!` : `One move. ONE. My grandma's fantasy team makes more moves and she's a ghost.`,
          team.approval < 30 ? `${team.approval}% approval! The owner's dog has higher approval and it bit him!` : `${team.approval}% approval. I'm the other ${100 - team.approval}%. All of it. Just me.`,
          f.pos === "bottom" ? `DEAD LAST! ${ord(f.n)} OF ${f.n}! THERE'S NO ${ord(f.n + 1)}, ${M}! I CHECKED!` : `${ord(team.rank)} place! Nobody remembers ${ord(team.rank)} place! Even ${ord(team.rank)} place forgets!`,
          `Security keeps asking me to leave. I keep saying no. It's working.`,
          `${f.leader.manager} would never hold a presser this embarrassing. ${f.leader.manager} would hold a WORSE one. But still.`,
        ],
      },
      {
        id: "dale",
        name: "Dale Pruitt",
        role: "Waiver Wire Gazette",
        look: cast("reporter"),
        x: 295,
        scale: 1.0,
        mood: bad ? "smug" : "neutral",
        behavior: "wander",
        range: 30,
        speed: 35,
        facing: 1,
        voice: "reporter",
        lines: [
          `Thirty-four years on this beat. I have never seen a ${R} team look this smug. Or this sweaty.`,
          bad ? `I already wrote the headline. "${f.L} AND OUT." Just need a quote to ruin.` : `I already wrote the headline. Just need ONE stupid quote. Shouldn't take long.`,
          `Rick, sit down. Rick. Rick, that's my chair.`,
          f.flip ? `${M} signed ${f.flip.dropped[0]} and cut him before the ink dried. That's my lede.` : `I've got eleven questions and they're all the same question: "why?"`,
          `Pruitt, Waiver Wire Gazette. Yes, we still print. No, nobody reads it. Doesn't matter.`,
        ],
      },
      {
        id: "camop",
        name: "Sal",
        role: "Camera op",
        look: cast("janitor"),
        x: 390,
        scale: 0.96,
        mood: "sad",
        behavior: "idle",
        facing: 1,
        voice: "janitor",
        lines: [
          `Twenty years running camera. Never once filmed good news in this room.`,
          bad ? `I zoom in on the sweat. The sweat is the story.` : `${M} keeps winking at the lens. I've had to wipe it twice.`,
          `If ${M} cries, that's overtime. Please cry.`,
          `Don't trip on the cables. Rick trips on the cables on purpose. For the lawsuit.`,
          `The donuts are from last week's presser. And the one before that.`,
        ],
      },
      {
        id: "brenda",
        name: "Brenda Vasquez-Holt",
        role: "Little Jerusalem Ledger",
        look: cast("reporter"),
        x: 480,
        scale: 0.92,
        mood: "smug",
        behavior: "idle",
        facing: 1,
        voice: "reporter",
        lines: [
          `I brought a spreadsheet. ${M}'s row is highlighted. Not in a good color.`,
          `${team.points.toFixed(1)} points for. I ran it six ways. It's ${team.rank <= 3 ? "annoyingly good" : "still bad"} all six.`,
          f.above ? `${f.above.name} is one spot ahead at ${rec(f.above)}. I'd like a comment from someone who isn't sweating.` : `First place. Fine. I'll find something. I always find something.`,
          `Vasquez-Holt, Ledger. I don't ask questions. I ask follow-ups to questions you haven't survived yet.`,
          f.below ? `${f.below.name} is right behind you at ${rec(f.below)}. Can you feel their breath on your neck?` : `Dead last. The spreadsheet ends here. There's no row below you. Just void.`,
        ],
      },
      {
        id: "chip",
        name: "Chip Malone",
        role: "WFFL 1440 AM",
        look: cast("reporter"),
        x: 575,
        scale: 1.05,
        mood: "angry",
        behavior: "pace",
        range: 28,
        speed: 40,
        voice: "reporter",
        lines: [
          `CHIP MALONE, 1440 AM, THE BLOWHARD! I'm not shouting, this is my indoor voice!`,
          a1 ? `${a1}?! You picked up ${a1}?! My callers are going to need therapy!` : `No signings! Phone lines are melting! Line four is just a man screaming!`,
          d1 ? `Somebody find ${d1}! I want ${d1} on the air TONIGHT telling us what really happened!` : `I'm paid by the decibel and this presser is putting my kids through college.`,
          `We go live in thirty. ${M}, say something stupid. Anything. Help me out.`,
          `I've been banned from four press rooms. This is the only one with donuts.`,
        ],
      },
      {
        id: "deb",
        name: "Deb",
        role: "Channel 4",
        look: cast("deb"),
        x: 675,
        mood: "neutral",
        behavior: "wander",
        range: 45,
        speed: 45,
        voice: "deb",
        lines: [
          `Deb, Channel 4. I've covered three hurricanes. This is worse.`,
          `${team.approval}% owner approval. I'll say it on air like it's a temperature.`,
          `Back to you in the studio. Please. Take it back. I'm begging.`,
          bad ? `My producer wants tears. I told him give it ten minutes.` : `My producer wants tears. This one's too happy. Gross.`,
          `I'm standing here so the camera gets the podium in the background. That's the whole job.`,
        ],
      },
      {
        id: "pr",
        name: "PR guy Todd",
        role: "Take the podium",
        look: cast("kevin"),
        x: 930,
        scale: 0.92,
        facing: -1,
        mood: bad ? "panic" : "neutral",
        behavior: "pace",
        range: 30,
        speed: 30,
        voice: "kevin",
        action: "press",
        lines: [
          `Okay. Okay. You. Intern. ${M} is done. You're answering the rest.`,
          `Just don't say anything about the record. Or the roster. Or the season. Or ${M}.`,
          `Tap me when you're ready. You're never ready. Nobody is.`,
          `Rule one: deny. Rule two: deny harder. There's no rule three.`,
          `The reporters can smell fear. Wear deodorant. Mentally.`,
        ],
      },
      {
        id: "gm",
        name: M,
        role: team.name,
        look: gmLook(team),
        x: GM_X,
        facing: -1,
        behavior: "idle",
        voice: "gm",
        mood: f.mode === "freefall" ? "panic" : f.mode === "losing" ? "sad" : good ? "smug" : "neutral",
        lines: [
          `We're ${R}. I'd like to thank... nobody. I did this.`,
          bad ? `Every loss is a lesson. I've learned ${f.L} lessons in a row. I'm the smartest man alive.` : good ? `${f.W} straight. I'm not saying I'm a genius. The schedule is saying it.` : `${R} is a record. Records are history. History is written by me. Next.`,
          `${ord(team.rank)} out of ${f.n}. That's the number on the paper. I don't trust paper.`,
          f.idle ? `I didn't make any moves because the waiver wire hasn't earned me.` : a1 ? `${a1} is the move. I'm not explaining it. You wouldn't understand it. I don't either.` : `I made moves. Big moves. Subtraction moves.`,
          `No comment. No further comment. That was also a comment. Strike that.`,
          `I'd like to speak directly to ${f.leader.rosterId === team.rosterId ? f.second.manager : f.leader.manager}: I'm coming. Not soon. But I'm coming.`,
        ],
      },
    ];

    if (f.guy) {
      const p = f.guy;
      npcs.push({
        id: "guy",
        name: p.name,
        role: f.isNew ? "Just signed" : "Benchwarmer",
        look: playerLook(p, team),
        x: 765,
        scale: 1.04,
        facing: 1,
        mood: f.isNew ? "panic" : "sad",
        behavior: "idle",
        voice: "player",
        lines: f.isNew
          ? [
              `Hi. ${p.name}. I just signed. Is it always like this?`,
              `They said there'd be a jersey ceremony. There's a man screaming at a podium.`,
              `I haven't unpacked. Should I unpack? Everyone keeps saying don't unpack.`,
              `${M} called me "the piece." The piece of what? Nobody will tell me.`,
              f.churn ? `Guy in the locker next to me has been here eleven hours. He's a veteran.` : `I'm just happy to be here. That's what you're supposed to say, right?`,
            ]
          : [
              `${p.name}. I'm on this roster. Has anybody told ${M}?`,
              `I came for the press conference. I'm not in it. I'm never in it.`,
              `Every week I get dressed. Every week I sit. It's a lifestyle now.`,
              `If anyone asks a question about me, I'd like to be in the room. I am in the room.`,
              `I'd like to request playing time. Or a ride home. Either.`,
            ],
      });
    }
    return npcs;
  },

  script: (ctx) => {
    const { team } = ctx;
    const f = facts(ctx);
    const M = team.manager;
    const R = rec(team);
    const { W, L } = f;
    const a = f.added;
    const d = f.dropped;
    const s: { who: string; text: string }[] = [];
    const say = (who: string, text: string) => s.push({ who, text });

    const open: Record<Mode, [string, string]> = {
      freefall: [
        `${M} will take a few questions. Questions about the ${L}-game losing streak will NOT be taken. Please.`,
        `I want to open by saying I have never been more confident in anything in my entire life. *drinks entire pitcher of water*`,
      ],
      losing: [
        `${M} has five minutes. Keep it to football. Nothing about the last ${L} weeks.`,
        `Look. ${L} losses in a row is just ${L} wins that haven't happened yet. That's math.`,
      ],
      rolling: [
        `${M} will now take questions about the ${W}-game win streak. I was told to say "humbly." Nobody meant it.`,
        `I'd like to thank myself. Just myself. ${W} straight. I'll be signing autographs after. Ten bucks.`,
      ],
      winning: [
        `${M} is in a great mood for once. Softballs only, people. Let's keep it that way.`,
        `${W} in a row. I'm not saying I'm a genius. I'm letting the record say it. Loudly.`,
      ],
      flat: [
        `${M} is here to discuss a ${R} season. Try to stay awake.`,
        `We're ${R}. That's a record. It exists. It is a fact about us. Next question.`,
      ],
    };
    say("pr", open[f.mode][0]);
    say("gm", open[f.mode][1]);

    const q1: Record<Mode, [string, string]> = {
      freefall: [
        `Dale Pruitt, Gazette. ${L} straight losses. At what point does this become a hostage situation?`,
        `Hostage implies someone's coming to rescue us, Dale. Nobody is coming. I've made peace with that.`,
      ],
      losing: [
        `Dale Pruitt, Gazette. ${L} straight. Is the plan to keep losing until the other teams feel bad?`,
        `I don't read the standings. I don't read anything. I can barely read this podium.`,
      ],
      rolling: [
        `Dale Pruitt, Gazette. ${W} straight wins. Who did you pay, and how much?`,
        `I paid with SKILL, Dale. Skill and refreshing the Sleeper app at 3am like a fucking raccoon.`,
      ],
      winning: [
        `Dale Pruitt, Gazette. ${W} wins in a row. Is this real, or are we all being punked?`,
        `It's real. I feel it in my bones. My bones have been wrong before. Not THIS time.`,
      ],
      flat: [
        `Dale Pruitt, Gazette. You're ${R}. Name one thing this team is actually good at.`,
        `Showing up. Every week. We are undefeated at showing up, Dale.`,
      ],
    };
    say("dale", q1[f.mode][0]);
    say("gm", q1[f.mode][1]);

    const nm = (t: Team | undefined) => t?.manager ?? f.bottom.manager;
    const q2: Record<string, [string, string]> = {
      top: [
        `Brenda Vasquez-Holt, Ledger. ${R}, 1st of ${f.n}. Everyone in this league is plotting against you. Comment?`,
        `Let them plot. ${f.second.manager} can come take it. I'll be right here. At this podium. Forever.`,
      ],
      bottom: [
        `Brenda Vasquez-Holt, Ledger. ${ord(f.n)} of ${f.n}. Dead last. My spreadsheet put you in red font. Thoughts?`,
        `Dead last is first place if you hold the standings upside down. I've been holding them upside down for weeks.`,
      ],
      contender: [
        `Brenda Vasquez-Holt, Ledger. You're ${ord(team.rank)}. ${f.leader.manager} is ${rec(f.leader)}. Why are you worse than ${f.leader.manager}?`,
        `${f.leader.manager} peaked. I can smell it. Smells like a man about to get humbled. By me. Eventually.`,
      ],
      basement: [
        `Brenda Vasquez-Holt, Ledger. ${ord(team.rank)} of ${f.n}. Only ${f.below?.name ?? f.bottom.name} keeps you out of the basement.`,
        `${nm(f.below)} is my insurance policy. Every night I pray ${nm(f.below)} keeps losing. Is that wrong? Don't answer.`,
      ],
      mid: [
        `Brenda Vasquez-Holt, Ledger. ${ord(team.rank)}, wedged between ${f.above?.name ?? "nobody"} and ${f.below?.name ?? "nobody"}. Most average team alive?`,
        `Average is a CHOICE, Brenda. A strategic choice. I chose it. On purpose. Write that down.`,
      ],
    };
    say("brenda", q2[f.pos][0]);
    say("gm", q2[f.pos][1]);

    const heckle1: Record<Mode, string> = {
      freefall: `FIRE ${M.toUpperCase()}! FIRE ${M.toUpperCase()} INTO THE SUN!`,
      losing: `YOU SUCK! I DROVE FORTY MINUTES FOR THIS?`,
      rolling: `FRAUD! ${W} WINS AGAINST NOBODY! FRAUD!`,
      winning: `LUCKY! YOU'RE LUCKY AND YOU KNOW IT!`,
      flat: `${R}?! MY DOG COULD GO ${R}! MY DOG IS A DRAWING ON A NAPKIN!`,
    };
    say("rick", heckle1[f.mode]);

    if (f.flip) {
      const gone = f.flip.dropped[0];
      say("chip", `CHIP MALONE, 1440! You signed ${gone} and cut him before he found the bathroom! What the hell happened?`);
      say("gm", `${gone} knows what he did. I don't. But he does.`);
    } else if (f.churn) {
      const names = a.length ? a.slice(0, 2).join(" and ") : d.slice(0, 2).join(" and ");
      say("chip", `CHIP MALONE, 1440! ${Math.max(team.moves, f.stories.length)} roster moves! ${names || "Nobody"}! Do you even know who's on your team?`);
      say("gm", a[0] ? `Of course I do. There's ${a[0]}. And... guys. Great guys. Can't name 'em. Great guys.` : `Of course. Fewer people than last week. That's progress.`);
    } else if (f.idle) {
      say("chip", `CHIP MALONE, 1440! ZERO roster moves! The waiver wire is RIGHT THERE! Do you know the app has other buttons?`);
      say("gm", f.mode === "freefall" || f.mode === "losing" ? `Moves are for teams with problems. ...Next question. NEXT QUESTION.` : `You don't fix what isn't broken, Chip. You also don't LOOK at it. Ever.`);
    } else if (a[0]) {
      say("chip", `CHIP MALONE, 1440! You picked up ${a[0]}${d[0] ? ` and dumped ${d[0]}` : ""}. That's the big swing? THAT?`);
      say("gm", `${a[0]} is the piece. Every team needs a piece. He's mine. I'm not explaining what a piece is.`);
    } else {
      say("chip", `CHIP MALONE, 1440! You dropped ${d[0] ?? "a guy"} and signed NOBODY! Explain yourself!`);
      say("gm", `Addition by subtraction. Mostly subtraction. Fully subtraction, if we're being honest.`);
    }

    if (f.guy) {
      say(
        "guy",
        f.isNew
          ? `Hi, ${f.guy.name}. I literally just got here. Should I still unpack?`
          : `${f.guy.name} here. I'm on this roster. Is anyone going to ask about me?`,
      );
      say("gm", f.isNew ? `Don't unpack. Nobody unpacks. Sit down.` : `Who let him in? Todd, who let him in?`);
    }

    const ap = team.approval;
    say(
      "deb",
      `Deb, Channel 4. Owner approval is ${ap}%. ${ap < 25 ? "That's lower than the stadium hot dogs." : ap >= 80 ? "The owner's furious he can't find a reason to be furious." : "Fans describe you as \"fine, I guess.\""} Reaction?`,
    );
    say(
      "gm",
      ap < 25
        ? `${ap} percent is a number. You know what else is a number? Zero. That's how many fucks I have left.`
        : ap >= 80
          ? `${ap} is too low. Who are the other ${100 - ap} percent? Get their names, Todd. Get their NAMES.`
          : `${ap}%. That's a C. C stands for Champion. Look it up. Don't look it up.`,
    );

    say("pr", f.mode === "freefall" || f.mode === "losing" ? `Okay! Great! Last question! Please let it be about the weather!` : `Let's wrap it up before ${M} says something we have to delete.`);

    const q5: Record<Mode, [string, string]> = {
      freefall: [
        `Follow-up. Are the moving trucks out front for you, or is the whole franchise leaving?`,
        `I'm not answering that. I'm going to sing the national anthem now. Everybody up. EVERYBODY UP.`,
      ],
      losing: [
        `Follow-up. What exactly is the plan, and does it involve a different manager?`,
        `The plan is in an envelope. The envelope is in a safe. The safe is in a lake. Next.`,
      ],
      rolling: [
        `Follow-up. When do we start building the statue, and can it be smaller this time?`,
        `BIGGER. The statue gets BIGGER. I want it visible from ${f.bottom.rosterId === team.rosterId ? f.second.name : f.bottom.name}'s stadium.`,
      ],
      winning: [
        `Follow-up. How, specifically, are you planning to blow this?`,
        `I'm not gonna blow it. I'm gonna blow it UP. Different thing. Better thing. Shut up, Dale.`,
      ],
      flat: [
        `Follow-up. Is "mediocre" the ceiling or the floor?`,
        `The floor is lava, Dale. WE are the lava. Think about it. Actually don't.`,
      ],
    };
    say("dale", q5[f.mode][0]);
    say("gm", q5[f.mode][1]);

    say("camop", f.mode === "freefall" ? `I'm zooming in on the sweat. The sweat has its own sweat.` : f.mode === "rolling" ? `He's winking at the lens again. I'm out of memory card.` : `Forty minutes of footage. None of it usable. Classic.`);

    const heckle2: Record<Mode, string> = {
      freefall: `SELL THE TEAM! SELL IT TO ME! I'LL RUN IT INTO THE GROUND ON PURPOSE! FASTER!`,
      losing: `${L} STRAIGHT! MY BLOOD PRESSURE HAS A LOSING STREAK! IT'S LOSING TO ME!`,
      rolling: `${team.rank === 1 ? "FIRST PLACE" : ord(team.rank).toUpperCase() + " PLACE"} AND ACTING LIKE YOU INVENTED FOOTBALL! SIT DOWN!`,
      winning: `ENJOY IT, ${M}! I'LL BE HERE WHEN IT FALLS APART! I'M ALWAYS HERE!`,
      flat: `BORING! THIS TEAM IS A WAITING ROOM WITH A LOGO!`,
    };
    say("rick", heckle2[f.mode]);

    say(
      "brenda",
      f.mode === "freefall" || f.mode === "losing"
        ? `Final question. Do you want to apologize to the fans now, or after next week?`
        : f.mode === "flat"
          ? `Final question. ${f.leader.name} is ${rec(f.leader)}. Does that keep you up at night, or do you sleep like a ${R} team?`
          : `Final question. Who in this league is actually scared of you? Names, please.`,
    );
    say(
      "gm",
      f.mode === "freefall"
        ? `I'd like to apologize to the fans. *unfolds paper* ...no I wouldn't. God bless. Goodnight.`
        : f.mode === "losing"
          ? `I'll apologize when I'm wrong. Which, statistically, is coming up. Thank you.`
          : f.mode === "flat"
            ? `I sleep great. Average men sleep great. That's our one edge.`
            : `Everyone. Especially ${f.leader.rosterId === team.rosterId ? f.second.manager : f.leader.manager}. I can hear the crying from here.`,
    );

    say("pr", `THAT'S ALL THE TIME WE HAVE. Mics off. Somebody unplug Rick.`);
    say("rick", `I'M NOT PLUGGED IN! I'M JUST LIKE THIS!`);
    say("pr", `You. Intern. ${M} is done. You're taking the next round of questions. Tap me.`);
    return s;
  },

  Background: (ctx) => {
    const { team } = ctx;
    const f = facts(ctx);
    const list = sponsors(ctx);
    const cols = [878, 942, 1006, 1070];
    const rows = [50, 80, 110, 140, 170, 200, 230, 260];
    const days = team.streak > 0 ? team.streak * 7 : 0;
    const bad = team.streak < 0;
    return (
      <>
        <image href="/art/press.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />

        {/* EXIT sign */}
        <rect x={51} y={83} width={40} height={19} fill="#22c55e" stroke={INK} strokeWidth={1.5} />
        <text x={71} y={98} textAnchor="middle" fontSize={15} fill="#f0fdf4" style={SIGN}>EXIT</text>

        {/* Days since last embarrassment */}
        <g className="press-sway">
          <line x1={252} y1={30} x2={236} y2={44} stroke={INK} strokeWidth={1.5} />
          <line x1={252} y1={30} x2={268} y2={44} stroke={INK} strokeWidth={1.5} />
          <rect x={210} y={44} width={84} height={78} rx={3} fill="#fef3c7" stroke={INK} strokeWidth={2.5} />
          <text x={252} y={58} textAnchor="middle" fontSize={9.5} fill={INK} style={SIGN}>DAYS SINCE LAST</text>
          <text x={252} y={69} textAnchor="middle" fontSize={9.5} fill="#b91c1c" style={SIGN}>EMBARRASSMENT</text>
          <rect x={226} y={73} width={52} height={33} rx={2} fill={INK} />
          <text x={252} y={101} textAnchor="middle" fontSize={31} fill={bad ? "#ef4444" : "#4ade80"} className={bad ? "blink" : undefined} style={SIGN}>
            {days}
          </text>
          <text x={252} y={117} textAnchor="middle" fontSize={8.5} fill={INK} style={SIGN}>
            {team.streak < 0 ? `${-team.streak} STRAIGHT L'S. RESET DAILY.` : team.streak > 0 ? `${team.streak} STRAIGHT W'S` : "NO STREAK. NO PULSE."}
          </text>
        </g>

        {/* Wall TV: live feed */}
        <rect x={497} y={58} width={157} height={90} fill="#0b1120" />
        <rect x={497} y={58} width={157} height={17} fill="#b91c1c" />
        <circle cx={507} cy={66.5} r={4} fill="#fff" className="blink" />
        <text x={515} y={71} fontSize={11} fill="#fff" style={SIGN}>LIVE · LJR NEWS · WEEK {ctx.data.week}</text>
        <text x={575} y={93} textAnchor="middle" fontSize={11} fill="#cbd5e1" style={SIGN} textLength={Math.min(145, team.name.length * 6)} lengthAdjust="spacingAndGlyphs">
          {team.name.toUpperCase()}
        </text>
        <text x={575} y={124} textAnchor="middle" fontSize={32} fill={bad ? "#f87171" : team.streak > 0 ? "#4ade80" : "#fde047"} style={SIGN}>
          {rec(team)} · {ord(team.rank)}
        </text>
        <rect x={497} y={131} width={157} height={17} fill="#fde047" />
        <text x={575} y={143.5} textAnchor="middle" fontSize={10.5} fill={INK} style={SIGN} textLength={Math.min(148, team.status.length * 5.2)} lengthAdjust="spacingAndGlyphs">
          {team.status.toUpperCase()}
        </text>

        {/* Sponsor step-and-repeat wall, painted over the backdrop's blank panels (and its podium, which the GM's podium replaces) */}
        <rect x={870} y={27} width={390} height={266} fill="#1a3167" />
        {rows.map((y, r) =>
          cols.map((x, c) => {
            const name = list[(r * 3 + c) % list.length];
            const dark = (r + c) % 2 === 0;
            return (
              <g key={`${r}-${c}`}>
                <rect x={x} y={y} width={58} height={22} rx={1.5} fill={dark ? "#2563eb" : "#e2e8f0"} stroke={INK} strokeWidth={1} />
                <text
                  x={x + 29}
                  y={y + 15.5}
                  textAnchor="middle"
                  fontSize={11}
                  fill={dark ? "#fde047" : "#1e3a8a"}
                  style={SIGN}
                  textLength={Math.min(52, name.length * 4.4)}
                  lengthAdjust="spacingAndGlyphs"
                >
                  {name}
                </text>
              </g>
            );
          }),
        )}
        <text x={1003} y={43} textAnchor="middle" fontSize={11} fill="#e2e8f0" style={SIGN} opacity={0.9}>
          {f.mode === "freefall" ? "OUR SPONSORS (THE ONES WHO STAYED)" : "OFFICIAL PRESS PARTNERS"}
        </text>

        {/* Backstage curtain to LJR Studios */}
        <rect x={1136} y={118} width={88} height={22} rx={3} fill={INK} stroke="#475569" strokeWidth={1.5} />
        <text x={1180} y={134} textAnchor="middle" fontSize={14} fill="#ef4444" className="blink" style={SIGN}>● ON AIR</text>
        <rect x={1142} y={144} width={76} height={267} fill="#020617" stroke={INK} strokeWidth={3} />
        <rect x={1150} y={300} width={60} height={111} fill="#1e293b" />
        <path d="M1142 144 h30 q-6 130 -4 267 h-26 z" fill="#991b1b" stroke={INK} strokeWidth={2} />
        <path d="M1218 144 h-30 q6 130 4 267 h26 z" fill="#991b1b" stroke={INK} strokeWidth={2} />
        <path d="M1150 150 q4 120 2 255 M1160 150 q3 120 2 255 M1210 150 q-4 120 -2 255 M1200 150 q-3 120 -2 255" fill="none" stroke="#7f1d1d" strokeWidth={2} />
        <rect x={1138} y={140} width={84} height={10} fill="#facc15" stroke={INK} strokeWidth={1.5} />

        {/* Camera flashes on the rigs */}
        <g className="press-flash" style={{ animationDelay: "-0.4s" }}>
          <path d="M394 140 l4 9 10 2 -10 2 -4 9 -4 -9 -10 -2 10 -2 z" fill="#fff" />
          <circle cx={394} cy={151} r={7} fill="#fff" opacity={0.8} />
        </g>
        <g className="press-flash" style={{ animationDelay: "-1.9s" }}>
          <path d="M492 173 l4 9 10 2 -10 2 -4 9 -4 -9 -10 -2 10 -2 z" fill="#fff" />
          <circle cx={492} cy={184} r={7} fill="#fff" opacity={0.8} />
        </g>
      </>
    );
  },

  Foreground: (ctx) => {
    const { team } = ctx;
    const f = facts(ctx);
    const bad = team.streak < 0;
    const sweaty = f.mode === "freefall" || f.mode === "losing";
    // More chaos = more flashes. A team in freefall gets strobed.
    const flashes = [
      { x: 300, y: 200, d: 0 },
      { x: 470, y: 215, d: 1.1 },
      { x: 600, y: 190, d: 2.3 },
      { x: 700, y: 210, d: 0.6 },
      { x: 360, y: 230, d: 1.7 },
      { x: 540, y: 240, d: 2.8 },
    ].slice(0, Math.min(6, 2 + Math.abs(team.streak)));
    const nameLen = team.name.length;
    return (
      <>
        {/* Screen-wide flash wash when the cameras pop */}
        <rect x={0} y={0} width={1260} height={540} fill="#fff" className="press-wash" pointerEvents="none" style={{ animationDelay: "-0.4s" }} />

        {flashes.map((p, i) => (
          <g key={i} className="press-flash" style={{ animationDelay: `-${p.d}s`, animationDuration: sweaty ? "2.2s" : "3.4s" }} pointerEvents="none">
            <path d={`M${p.x} ${p.y - 14} l4 10 12 3 -12 3 -4 10 -4 -10 -12 -3 12 -3 z`} fill="#fff" stroke="#fde047" strokeWidth={1} />
          </g>
        ))}

        {/* Sweat (losers) or smug sparkle (winners) over the podium */}
        {sweaty
          ? [0, 0.5, 1.1].map((dl, i) => (
              <path
                key={i}
                className="press-sweat"
                style={{ animationDelay: `-${dl}s` }}
                d={`M${GM_X - 30 + i * 28} ${228 + (i % 2) * 8} q5 8 0 12 q-5 -4 0 -12 z`}
                fill="#7dd3fc"
                stroke={INK}
                strokeWidth={1}
                pointerEvents="none"
              />
            ))
          : f.mode === "rolling" || f.mode === "winning"
            ? [0, 1].map((i) => (
                <path
                  key={i}
                  className="burst"
                  style={{ animationDelay: `-${i * 1}s` }}
                  d={`M${GM_X + 34 - i * 70} ${226 + i * 10} l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z`}
                  fill="#fde047"
                  stroke={INK}
                  strokeWidth={1}
                  pointerEvents="none"
                />
              ))
            : null}

        {/* Floor-level podium the GM is hiding behind */}
        <g pointerEvents="none">
          {[-26, -12, 0, 12, 26].map((dx, i) => (
            <g key={i}>
              <path d={`M${GM_X + dx * 1.4} 346 Q${GM_X + dx * 1.2} 320 ${GM_X + dx * 0.6 - 14} ${296 + (i % 2) * 6}`} fill="none" stroke={INK} strokeWidth={3} />
              <rect x={GM_X + dx * 0.6 - 21} y={288 + (i % 2) * 6} width={13} height={9} rx={4} fill="#1f2937" stroke={INK} strokeWidth={1.5} transform={`rotate(-25 ${GM_X + dx * 0.6 - 14} ${292 + (i % 2) * 6})`} />
            </g>
          ))}
          <path d={`M${GM_X - 72} 340 h144 l-8 14 h-128 z`} fill="#b45309" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
          <path d={`M${GM_X - 64} 354 h128 l-10 ${FLOOR - 354} h-108 z`} fill="#92400e" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
          <path d={`M${GM_X - 40} 360 v${FLOOR - 368} M${GM_X + 40} 360 v${FLOOR - 368}`} stroke="#78350f" strokeWidth={2} />
          {/* Team nameplate */}
          <rect x={GM_X - 56} y={368} width={112} height={50} rx={4} fill={bad ? "#7f1d1d" : "#1e3a8a"} stroke={INK} strokeWidth={2.5} />
          <text x={GM_X} y={389} textAnchor="middle" fontSize={17} fill="#fff" style={SIGN} textLength={nameLen > 12 ? 100 : undefined} lengthAdjust="spacingAndGlyphs">
            {team.name.toUpperCase()}
          </text>
          <text x={GM_X} y={409} textAnchor="middle" fontSize={13} fill="#fde047" style={SIGN}>
            {rec(team)} · {team.streak > 0 ? `W${team.streak}` : team.streak < 0 ? `L${-team.streak}` : "—"}
          </text>
          {/* Water glass: full for winners, knocked over for losers */}
          {bad ? (
            <path d={`M${GM_X + 44} 336 l18 -4 2 8 -18 4 z`} fill="#bae6fd" stroke={INK} strokeWidth={1.5} />
          ) : (
            <rect x={GM_X + 48} y={322} width={11} height={18} fill="#bae6fd" stroke={INK} strokeWidth={1.5} />
          )}
        </g>
      </>
    );
  },
};

export default room;
