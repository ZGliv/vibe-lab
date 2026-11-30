import { cast, gmLook, playerLook } from "../Character";
import type { Beat, NpcSpec, RoomCtx, RoomDef, Story, Team } from "../types";

/* ---------- data helpers (pure, deterministic) ---------- */

const BEBAS = { fontFamily: "var(--font-bebas), Impact, sans-serif" };
const INK = "#0f172a";

const ord = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};
const streakTag = (s: number) => (s > 0 ? `W${s}` : s < 0 ? `L${-s}` : "—");

function wrap(text: string, max: number) {
  const out: string[] = [];
  let cur = "";
  for (const w of text.split(/\s+/)) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= max) cur += " " + w;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  return out;
}

type Variant = "collapse" | "frenzy" | "roll" | "meh";

function show({ data, team: T }: RoomCtx) {
  const teams = data.teams;
  const N = teams.length;
  const byRank = [...teams].sort((a, b) => a.rank - b.rank);
  const leader = byRank[0];
  const second = byRank[1] ?? byRank[0];
  const byPoints = [...teams].sort((a, b) => b.points - a.points);
  const ptsRank = (t: Team) => byPoints.findIndex((x) => x.rosterId === t.rosterId) + 1;
  // the league's biggest disaster: worst losing streak, then lowest approval
  const disaster = [...teams].sort((a, b) => a.streak - b.streak || a.approval - b.approval || b.rank - a.rank)[0];
  const tStories = data.stories.filter((s) => s.rosterId === T.rosterId);
  const story: Story | undefined = tStories[0];
  const named = !!story && (story.added.length > 0 || story.dropped.length > 0);
  const newestInLeague = !!story && data.stories[0]?.id === story.id;
  const isLeader = T.rosterId === leader.rosterId;

  let variant: Variant;
  if (!isLeader && (T.streak <= -3 || T.rank > N - 3)) variant = "collapse";
  else if (named && (T.moves >= 3 || newestInLeague)) variant = "frenzy";
  else if (isLeader || T.rank <= 3 || T.streak >= 3) variant = "roll";
  else variant = "meh";

  // The uninvited guest: the leader (second place when the visitor follows the leader); in the meh
  // scene it is instead the team one spot above, which always exists because a meh team is 4th or lower.
  const rival = variant === "meh" ? teams.find((t) => t.rank === T.rank - 1) : undefined;
  const guest = rival ?? (isLeader ? second : leader);
  const bench = T.players.find((p) => !p.starter && p.pos !== "DEF");
  const starters = T.players.filter((p) => p.starter && p.pos !== "DEF");
  // the player who storms on to trash his own manager: a benched guy if there is one, else a starter
  const grump = bench ?? starters[T.rosterId % Math.max(1, starters.length)];
  const starter = grump ? starters.find((p) => p.pos === grump.pos && p.id !== grump.id) : undefined;
  // neighbours in the standings, and the most waiver-happy OTHER manager, so the shots spread around
  const above = teams.find((t) => t.rank === T.rank - 1);
  const below = teams.find((t) => t.rank === T.rank + 1);
  const busiest = teams.filter((t) => t.rosterId !== T.rosterId).sort((a, b) => b.moves - a.moves || a.rosterId - b.rosterId)[0] ?? T;
  return { N, leader, second, ptsRank, disaster, story, variant, guest, rival, isLeader, bench, grump, starter, above, below, busiest };
}

/** The verdict on the hero screen. Bottom-three teams on a win streak are not "in freefall". */
function verdict(S: Show, T: Team) {
  if (S.variant === "frenzy") return "PANIC BUYING";
  if (S.variant === "roll") return "CAN'T STOP WINNING";
  if (S.variant === "meh") return "STILL EXIST, REPORTEDLY";
  if (T.streak <= -3) return "IN FREEFALL";
  return T.rank === S.N ? "DEAD LAST" : "STILL DOWN HERE";
}

/* ---------- the scene ---------- */

// Stage marks (room x). Rick and Kevin hold the desk; the hot seat is between them.
// A fight leaves the winner about 120 past the loser's spot on the winner's side, so every brawl
// below is aimed so that landing spot is clear of anyone left standing.
const RICK = 470;
const KEVIN = 730;
const HOT = 600;
const SAL = 330;
const DEB = 880;
const GUS = 225;

type Show = ReturnType<typeof show>;

/** Everything the scene and the tappable lines say, resolved from real data. */
function cue(ctx: RoomCtx, S: Show) {
  const { team: T } = ctx;
  const st = S.story;
  return {
    T,
    S,
    D: S.disaster,
    G: S.guest,
    dIsT: S.disaster.rosterId === T.rosterId,
    A: st?.added[0],
    X: st?.dropped[0],
    P: S.grump,
    L: S.leader,
    B: S.busiest,
    /** The grump is a benched player (otherwise he is a starter). */
    benched: !!S.grump && !S.grump.starter,
    luck: S.ptsRank(T) > T.rank,
  };
}

function scene(ctx: RoomCtx): Beat[] {
  const c = cue(ctx, show(ctx));
  const { T, S, D, G, L, B, dIsT, A, X, P, benched } = c;
  const b: Beat[] = [];
  const beat = (x: Beat) => b.push(x);
  // Spoken lines use the manager, never the team name: one team name is a crude joke about a real
  // person, so team names only ever appear on the screen overlay and in name tags.
  const M = T.manager;

  if (S.variant === "collapse") {
    // PREMISE: Rick's on-air intervention turns into a trial; the manager agrees with nothing, bolts for
    // the Press Room door, and their own player flattens them before they reach it.
    const RUN = 1040; // short of the Press Room door; the grump blocks it from 1160
    const R = S.above ?? S.below ?? L; // the neighbour in the standings the manager points at
    if (T.streak <= -2) {
      beat({ who: "rick", do: "shake", fx: "quake", text: `Still on ${M}. Still losing. Kevin, how long since these assholes won?` });
      beat({ who: "kevin", pause: 500, text: `${-T.streak} straight losses. A coin taped to the lineup would be on a heater.` });
    } else if (T.streak > 0) {
      beat({ who: "rick", do: "shake", fx: "quake", text: `${M} won ${T.streak > 1 ? `${T.streak} straight` : "a game"} and is STILL ${ord(T.rank)}. Kevin, explain.` });
      beat({ who: "kevin", pause: 500, text: "It's a hot streak in a dumpster, Rick. Congratulations to the dumpster." });
    } else {
      beat({ who: "rick", do: "shake", fx: "quake", text: `Still on ${M}, still ${ord(T.rank)}. Kevin, is there a floor below this floor?` });
      beat({ who: "kevin", pause: 500, text: T.rank === S.N || !S.below ? "I checked, Rick. This is the basement's basement." : `Just ${S.below.manager}. And they're digging.` });
    }
    beat({ who: "rick", text: `Enough. SAL! Drag ${M} out here before I eat this fucking desk.` });
    beat({ who: "producer", do: "enter", to: SAL, text: "Found 'em in the parking lot, Rick. Rehearsing excuses to a traffic cone." });
    beat({ who: "gm", do: "enter", to: HOT, text: "I was told this was a podcast. With a gift bag." });
    beat({ who: "rick", do: "jump", text: "This is an INTERVENTION, you fucking menace. Kevin, read the letter." });
    beat({
      who: "kevin",
      text: X
        ? `"Dear ${M}. You cut ${X}${X.endsWith(".") ? "" : "."} ${X} sent us a thank-you card."`
        : A
          ? `"Dear ${M}. Picking up ${A} is not a plan. It's a cry for help."`
          : `"Dear ${M}. Zero moves all week. Blink if you're alive."`,
    });
    beat({ who: "gm", text: `I hear you. And respectfully, ${R.manager} is ${ord(R.rank)} and nobody drags THEM in here.` });
    beat({ who: "gm", do: "run", to: RUN, text: "Love this. Gotta go. Left my lineup in the car." });
    if (P) {
      beat({
        who: "grump",
        do: "enter",
        to: 1160,
        text: benched
          ? S.starter
            ? `Sit the fuck down. You benched me for ${S.starter.name}. You don't get a door.`
            : "Sit the fuck down. You benched me. You don't get a door."
          : "Sit the fuck down. I play my ass off every week and you STILL lose.",
      });
      beat({ who: "grump", do: "fight", with: "gm", text: `Your Honor, the prosecution rests. On ${M}.` });
      beat({ who: "rick", do: "cheer", text: "FINALLY somebody on that roster made a play!" });
    } else {
      beat({ who: "producer", do: "fight", with: "gm", text: "Somebody had to." });
      beat({ who: "rick", do: "cheer", text: "FINALLY somebody in this building made a play!" });
    }
    beat({
      who: "producer",
      do: "fall",
      pause: 700,
      text: T.approval <= 15 ? `Approval just came in. ${T.approval} percent. I'm gonna lie on the floor now.` : "Owner's on line one. He's just screaming. I'm gonna lie on the floor now.",
    });
    beat({
      who: "deb",
      do: "enter",
      to: P ? DEB : HOT,
      text:
        T.rank === S.N || !S.below
          ? "Rick, it's official: dead last. Fans are tailgating the funeral. Also, Sal's down."
          : dIsT
            ? "Rick, it's official: longest losing streak in the league. Also, Sal's down."
            : `Rick, even ${S.below.manager}'s fans are laughing at ${M}. Also, Sal's down.`,
    });
    beat({ who: "rick", text: "Sal knew the risks." });
    beat({ who: "janitor", do: "enter", to: GUS, text: `Two bodies before lunch. ${L.manager} never ends up on my floor. Just you, ${M}.` });
    if (P && benched) {
      beat({ who: "gm", text: `Okay. I'll change. ${P.name} starts next week.` });
      beat({ who: "grump", text: "Great. Now I have to play for you." });
    } else if (P) {
      beat({ who: "gm", text: `Okay. I'll change. Next week I'm benching ${P.name}.` });
      beat({ who: "grump", text: "Bench me? I just benched YOU, dipshit." });
    } else {
      beat({ who: "gm", text: "Okay. I'll change. Starting next week." });
      beat({ who: "rick", text: "You're on the floor, dipshit. Start with standing up." });
    }
  } else if (S.variant === "frenzy") {
    // PREMISE: the manager keeps making roster moves during the interview about making too many moves,
    // doesn't recognise their own player, gets decked, and the claim still goes through from the floor.
    // With a grump the hot seat moves right so his punch lands clear of Kevin; Rick swings from the desk.
    const seat = P ? 870 : HOT;
    beat({ who: "rick", do: "shake", fx: "quake", text: `Breaking news, same as every hour: ${M} touched the waiver wire AGAIN.` });
    beat({ who: "kevin", text: T.moves >= 2 ? `${T.moves} moves this week. The waiver wire filed a restraining order.` : "Newest move in the whole league. The ink isn't dry." });
    beat({ who: "rick", text: "Get 'em out here before they drop the fucking desk." });
    beat({
      who: "gm",
      do: "enter",
      to: seat,
      text: S.isLeader ? "Make it fast, Rick. Nobody stays in first by sitting still." : `Make it fast, Rick. ${L.manager} is in first and I'm reacting emotionally.`,
    });
    beat({ who: "rick", text: A ? `WHY did you pick up ${A}?` : `WHY did you cut ${X}?` });
    beat({ who: "gm", do: "spin", text: A ? `${A} was just LYING there, Rick. On the wire. For FREE.` : `${X} looked at me funny. In my head.` });
    beat({ who: "kevin", text: X ? `${X} found out from the chyron. Like the rest of us.` : "They didn't even cut anybody. They just like the sound of the button." });
    beat({ who: "producer", do: "enter", to: SAL, text: "Rick! They just put in ANOTHER claim. During that sentence." });
    beat({ who: "rick", do: "jump", fx: "quake", text: "PUT. THE PHONE. DOWN." });
    if (P) {
      beat({ who: "grump", do: "enter", to: 1010, text: benched ? "My phone just buzzed with my own name. Am I NEXT?" : "I'm your STARTER. Why am I on your drop screen?" });
      beat({ who: "gm", text: "Sorry, who are you? Are you on waivers?" });
      beat({ who: "grump", do: "shake", text: "I'm ON YOUR TEAM, you dipshit. I've been on your team the WHOLE TIME." });
      beat({ who: "grump", do: "fight", with: "gm", text: "Drop THIS." });
      beat({ who: "gm", text: "...Claim went through." });
    } else {
      beat({ who: "rick", do: "fight", with: "gm", text: "I GOT THE PHONE! I GOT THE FUCKING PHONE!" });
      beat({ who: "gm", text: "...Claim went through. Thanks, Rick." });
    }
    beat({ who: "kevin", text: "They made a move while unconscious. Honestly, their best one yet." });
    beat({ who: "producer", do: "fall", pause: 600, text: "I'm lying down too. Nobody claim me." });
    beat({
      who: "janitor",
      do: "enter",
      to: GUS,
      text:
        B.moves > T.moves
          ? `${B.manager} made more moves than you, and nobody had to tackle them.`
          : B.moves > 0
            ? `${B.manager} churned the wire all week. Next to you they look retired.`
            : "Mopped this floor all year. You're the only mess that makes itself.",
    });
    beat({ who: "gm", text: "Kevin. I put a claim on your chair." });
  } else if (S.variant === "roll") {
    // PREMISE: Rick physically cannot say one nice thing about a winning team (rule of three: stammer,
    // stammer, faint); Kevin says it flat; Rick's only compliment is his fists on the uninvited guest.
    // Sal works the right side here so the guest can walk in from the left and get hit clear of everyone.
    const pr = S.ptsRank(T);
    beat({ who: "rick", text: `New segment: I say ONE nice thing about ${M}. Doctor's orders. Bring 'em out.` });
    beat({ who: "kevin", text: "He practiced in the mirror all week. The mirror requested a trade." });
    beat({ who: "gm", do: "enter", to: HOT, text: "Thank you, Rick. Honestly? It's all about process." });
    beat({ who: "gm", do: "cheer", text: S.isLeader ? "FIRST PLACE, MOTHERFUCKERS!" : T.streak >= 2 ? `${T.streak} STRAIGHT, MOTHERFUCKERS!` : `${ord(T.rank).toUpperCase()} PLACE, MOTHERFUCKERS!` });
    beat({ who: "rick", do: "shake", text: "You are a gifted... a brilliant... LUCKY PIECE OF SHIT." });
    beat({ who: "producer", do: "enter", to: 860, text: 'Rick. Read the card. It says "congratulations." One word.' });
    beat({ who: "rick", do: "jump", fx: "quake", text: S.bench ? `Con... grat... YOU BENCHED ${S.bench.name.toUpperCase()}, YOU ANIMAL!` : "Con... grat... YOUR BENCH IS EMPTY, YOU ANIMAL!" });
    if (P) {
      beat({ who: "grump", do: "enter", to: 1010, text: benched ? `Thank you! ${M} benches me and still wins. Imagine with a brain.` : `Let's be clear. We win DESPITE ${M}.` });
      beat({ who: "gm", text: "I literally set the lineup that wins!" });
      beat({ who: "grump", text: "You set it like a raccoon opening a trash can. It just happened to work." });
    }
    beat({ who: "kevin", text: c.luck ? `For the record, ${ord(pr)} in points. The wins are luck.` : `For the record, ${ord(pr)} in points. It's real. I'm so sorry, Rick.` });
    beat({ who: "rick", do: "fall", pause: 700, text: c.luck ? "Luck. I knew it. I can die happy." : "Then I'd rather die." });
    beat({ who: "kevin", text: `Congratulations, ${M}.` });
    beat({ who: "rick", do: "getup", fx: "flash", text: "WHO SAID THE WORD. WHO SAID IT IN MY STUDIO." });
    beat({
      who: "guest",
      do: "enter",
      to: 220,
      text: G.rosterId === L.rosterId ? `${G.manager}, first place. Enjoy the view from down there, ${M}.` : `${G.manager}, second place. Here to watch ${M} choke. Up close.`,
    });
    beat({ who: "rick", do: "fight", with: "guest", text: "There. I said something nice. With my hands." });
    beat({ who: "gm", do: "cheer", text: "Rick! Was that for me? Was that the compliment?" });
    beat({ who: "rick", text: "Don't. Make it. Weird." });
  } else {
    // PREMISE: the manager is so forgettable nobody can see them standing right there. Kevin's standings
    // read skips them, the team photo crops them, they knock out the team one spot above and Rick only
    // notices the victim. They run back to the middle to be seen and slip on Gus's wet floor (set up early).
    // The rival walks in by the Press Room door so the brawl plays out stage right, away from the desk.
    const up = S.above ?? L;
    const down = S.below ?? D;
    beat({ who: "rick", do: "spin", text: "Next team. The one I keep forgetting to hate. Kevin, who's up?" });
    beat({ who: "kevin", text: `Reading the standings... ${up.manager}... ${down.manager}... Huh. Nobody in between.` });
    beat({ who: "rick", text: "Great, skip 'em. DEB! Give me a team that's actually DYING!" });
    beat({ who: "deb", do: "enter", to: DEB, text: dIsT ? "Rick, nobody's dying out here. I'm interviewing a pigeon." : `Rick, I'm outside with ${D.manager}'s fans. They're booing the parking lot.` });
    beat({ who: "janitor", do: "enter", to: SAL, text: "Floor's wet. Just mopped the middle. Nobody stand in the middle." });
    beat({ who: "gm", do: "enter", to: HOT, text: `Hi! ${M}! Right here! In the middle!` });
    beat({ who: "kevin", fx: "flash", text: "Standings photo. Everybody squeeze in. ...Great, got everyone." });
    beat({ who: "gm", do: "jump", text: A ? `I was IN that! I picked up ${A} this week! I EXIST!` : "I was IN that! I set a lineup! On time! I EXIST!" });
    beat({ who: "kevin", text: "You came out as a smudge. I'll crop you." });
    if (P) {
      beat({
        who: "grump",
        do: "enter",
        to: 200,
        text: benched
          ? `${M} benched me. Took me a month to notice. That's how exciting we are.`
          : `I start for ${M}. Every Monday I see the score and go, "Oh, right. Them."`,
      });
    }
    beat({ who: "guest", do: "enter", to: 1100, text: `${G.manager}, one spot above you. Came by to see if you're real.` });
    beat({ who: "gm", do: "fight", with: "guest", text: "NOTICE ME NOW, MOTHERFUCKERS!" });
    beat({ who: "rick", do: "jump", text: `Somebody decked ${G.manager}! Who did that? WHO?` });
    beat({ who: "gm", do: "run", to: HOT, text: `ME! ${M}! Look! I'm in the MIDDLE!` });
    beat({ who: "gm", do: "fall", fx: "quake" });
    beat({ who: "janitor", text: "Middle of the floor. I said it once." });
    if (P) beat({ who: "grump", do: "walk", to: 1000, text: `Stepped on something. Felt like ${ord(T.rank)} place.` });
    beat({ who: "rick", text: "Never heard of 'em." });
  }
  return b;
}

/* ---------- the people ---------- */

/** Tappable lines. A character with no beats in the current scene gets their default set. */
function talk(ctx: RoomCtx, S: Show) {
  const { T, D, G, A, L, benched, luck } = cue(ctx, S);
  const M = T.manager;
  const def = {
    producer: ["Legal wants Rick to stop saying 'fuck'. Rick read the memo on air. Twice.", "I faint every segment. It's in my contract now.", "Sweat? No. This is studio humidity. Shut up."],
    deb: ["I'm 'live from the stadium'. The stadium is a poster of a stadium.", `The vibe around ${M}: "${T.status}"`, "Rick, I'm six feet away. Stop yelling."],
    janitor: ["Same coffee stain. Same screaming. Different body on the floor.", "That plant's been dying since week one. Most honest thing in the building.", "The ON AIR light never turns off. I asked. They said 'never'."],
  };
  if (S.variant === "collapse")
    return {
      ...def,
      rick: [`${M}, that's not a slump, that's a lifestyle.`, `I've screamed about ${M} so long my voice filed for workers' comp.`, `${L.manager} in first and ${M} on my show. The universe hates me personally.`],
      kevin: [`I ran ten thousand sims. ${M} found an eleven-thousandth way to lose.`, `My model now outputs a shrug for ${M}.`, "I wrote the letter in Comic Sans. They deserved it."],
      producer: [`I've dragged ${M} in here three times. They go limp like a cat at the vet.`, def.producer[0], def.producer[1]],
      gm: [T.streak > 0 ? "I WON. Why am I still in the intervention?" : "It's not a losing streak if you stop counting.", "Interventions are for people who plan to change.", "My own player tackled me. On TV. In HD."],
      grump: [
        benched ? `Benched by ${M}. Like getting dumped by someone who's on fire.` : `I start every week for ${M}. That's not a job, that's a sentence.`,
        "Don't look at me. Look at the dumbass setting the lineup.",
        `Tell ${M} I said this live: you're fired.`,
      ],
      deb: [def.deb[0], `Fans asked me to stop saying ${M}'s name on air. Out of respect for the dead.`, def.deb[2]],
      janitor: [def.janitor[0], `That plant's been dying since week one. Still outlasting ${M}.`, def.janitor[2]],
    };
  if (S.variant === "frenzy")
    return {
      ...def,
      rick: [`${M} has made more moves than decisions.`, "I took their phone. They had a second phone.", `Somebody unplug ${M}'s phone. Then their router. Then the moon.`],
      kevin: [`I built a model of ${M}'s roster. It changed while I was building it.`, "My chair is on waivers. I've accepted it. I haven't forgiven it.", `Statistically, ${M} has rostered everyone. Including me.`],
      producer: ["They put in a claim while I was fainting. I felt it.", "We locked the studio Wi-Fi. They learned the password from the lock.", "My job is mostly lying on this floor now."],
      gm: ["I don't have a problem. I have a process. It runs every eleven minutes.", A ? `${A} is the future. Until Tuesday.` : "Is the desk rostered? Asking for me.", "Don't look at my phone. Why is everyone looking at my phone?"],
      grump: [`Every time ${M}'s phone buzzes, I flinch.`, "My manager doesn't know my name. My name is ON THE ROSTER.", "I'm one tap away from being a 'remember that guy.'"],
      janitor: ["I mop the floor. They clear the waivers. We both clean up messes.", "They cut a guy in the hallway. I had to mop him up emotionally.", `The ON AIR light never turns off. Neither does ${M}'s phone.`],
    };
  if (S.variant === "roll")
    return {
      ...def,
      rick: [`${M} is winning, and I want to see the paperwork.`, "I tried to say 'congratulations'. My body rejected it like a bad kidney.", `${D.manager} is in hell, and somehow I'm mad at ${M}.`],
      kevin: [
        luck ? "Their wins are luck. I have a chart. Nobody asked." : "It's real. I checked four times. I wanted to be wrong.",
        "Rick fainted rather than say 'congrats'. Data point.",
        "Winning teams make Rick sad. I've never been happier.",
      ],
      producer: ["The card says 'congratulations'. Rick has eaten four cards.", "Legal is asking if 'lucky piece of shit' counts as praise.", def.producer[2]],
      gm: ["Process. Trust the process. Don't look at the process.", "Say it, Rick. Say 'congratulations'. I'll wait.", "I'd thank my players, but they keep talking shit about me."],
      grump: [`We're winning. ${M} is just standing near it.`, `Every week I show up and ${M} takes the bow.`, `Tell ${M} I said this live: lucky dumbass.`],
      guest: [`Enjoy it, ${M}. It's a loan.`, "I'd sign autographs, but you vultures would just sell them.", "That was a cheap shot. And I respect it."],
    };
  return {
    ...def,
    rick: [`${M}? Is that a manager or a screensaver?`, `I'd roast ${M}, but I keep forgetting they're in the room.`, `${L.manager} in first, ${D.manager} on fire, and ${M}... exists.`],
    kevin: [`My model forgot ${M} twice. The second time on purpose.`, "I've seen them on the standings page. I scrolled past.", `My model predicted ${M} would exist. Nailed it.`],
    deb: [`Rick sends me to real disasters. ${M} can't even get booed.`, `I'd interview ${M}'s fans, but I couldn't find any.`, "Rick, I can hear you. We're in the same room."],
    gm: ["I'm not bad. I'm not good. I'm a rumor.", `I knocked out ${G.manager} and Rick asked who hurt him. ME, RICK.`, "Gus's floor hits harder than my whole lineup."],
    grump: [`I play for ${M}. I think. I'd have to check.`, `I play for ${M}. Even the scoreboard forgets to list us.`, `Tell ${M} I said this live: who?`],
    guest: [`One spot above ${M}. I'll take it.`, `I got knocked out by ${M}? Nobody saw it. So it didn't happen.`, "I came to gloat. Turns out there's nothing to gloat at."],
    janitor: ["Mopped the middle. Somebody always stands in the middle.", `Mopped around ${M} twice. Thought they were a mop bucket. At least the bucket gets used.`, "That plant's been dying since week one. More people know the plant."],
  };
}

function people(ctx: RoomCtx): NpcSpec[] {
  const { team: T } = ctx;
  const S = show(ctx);
  const { guest: G, leader: L } = S;
  const lines = talk(ctx, S);
  const panic = S.variant === "collapse" || S.variant === "frenzy";
  const guestRole = S.rival ? "Uninvited · one spot above" : G.rosterId === L.rosterId ? "Uninvited · 1st place" : "Uninvited · 2nd place";
  // Walk-ons this variant never brings on are left out, so no dead hidden characters or lines.
  const onstage = new Set(scene(ctx).map((beat) => beat.who));

  const all: NpcSpec[] = [
    { id: "rick", name: "Rick", role: "Host", look: cast("rick"), x: RICK, voice: "rick", mood: "angry", lines: lines.rick },
    { id: "kevin", name: "Kevin", role: "Analytics", look: cast("kevin"), x: KEVIN, facing: -1, voice: "kevin", mood: "neutral", lines: lines.kevin },
    { id: "producer", name: "Sal", role: "Floor producer", look: cast("reporter"), x: SAL, scale: 0.96, offstage: true, voice: "reporter", mood: "panic", lines: lines.producer },
    {
      id: "gm",
      name: T.manager,
      role: "In the hot seat",
      look: gmLook(T),
      x: HOT,
      offstage: true,
      voice: "gm",
      mood: panic ? "panic" : S.variant === "roll" ? "happy" : "sad",
      lines: lines.gm,
    },
    { id: "deb", name: "Deb", role: "'Live from the stadium'", look: cast("deb"), x: DEB, facing: -1, offstage: true, voice: "deb", mood: "neutral", lines: lines.deb },
    { id: "guest", name: G.manager, role: guestRole, look: gmLook(G), x: HOT, facing: -1, offstage: true, voice: "gm", mood: "smug", lines: "guest" in lines ? lines.guest : [] },
    ...(S.grump
      ? [
          {
            id: "grump",
            name: S.grump.name,
            role: S.grump.starter ? `Starts for ${T.name}` : `Benched by ${T.manager}`,
            look: playerLook(S.grump, T),
            x: 960,
            facing: -1 as const,
            offstage: true,
            voice: "player" as const,
            mood: "angry" as const,
            lines: lines.grump,
          },
        ]
      : []),
    { id: "janitor", name: "Gus", role: "Janitor", look: cast("janitor"), x: GUS, scale: 0.95, offstage: true, voice: "janitor", mood: "sad", lines: lines.janitor },
  ];
  return all.filter((n) => !n.offstage || onstage.has(n.id));
}

/* ---------- the wall: one headline, two big numbers ---------- */

function Panel({ x, y, w, h, label, value, color }: { x: number; y: number; w: number; h: number; label: string; value: string; color: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="#0b1530" opacity={0.92} />
      <text x={x + w / 2} y={y + 25} textAnchor="middle" fontSize={22} fill="#93c5fd" style={BEBAS}>{label}</text>
      <text x={x + w / 2} y={y + h - 9} textAnchor="middle" fontSize={h - 40} fill={color} style={BEBAS}>{value}</text>
    </g>
  );
}

function Background(ctx: RoomCtx) {
  const { team: T } = ctx;
  const S = show(ctx);
  const name = T.name.toUpperCase();
  const nameLines = name.length <= 14 ? [name] : wrap(name, 15).slice(0, 2);
  const nameSize = nameLines.length === 1 ? 36 : 26;
  const left =
    S.variant === "collapse"
      ? { label: T.streak < 0 ? "STREAK" : "RANK", value: T.streak < 0 ? streakTag(T.streak) : ord(T.rank).toUpperCase() }
      : S.variant === "frenzy"
        ? { label: "MOVES", value: String(T.moves) }
        : S.variant === "roll"
          ? { label: "RECORD", value: `${T.wins}-${T.losses}` }
          : { label: "RANK", value: ord(T.rank).toUpperCase() };
  const aprColor = T.approval < 35 ? "#f87171" : T.approval > 65 ? "#4ade80" : "#fde047";

  return (
    <>
      <image href="/art/studio.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />

      {/* ON AIR light on the left pillar */}
      <g>
        <rect x={179} y={146} width={66} height={34} rx={5} fill="#1e0b0b" stroke={INK} strokeWidth={3} />
        <rect className="blink" x={183} y={150} width={58} height={26} rx={3} fill="#ef4444" />
        <text x={212} y={171} textAnchor="middle" fontSize={23} fill="#fff7ed" style={BEBAS}>ON AIR</text>
      </g>

      {/* hero: the big centre screen. Text sits ~20 below the screen top, which the watch-mode frame crops. */}
      <g>
        <clipPath id="studio-main">
          <rect x={521} y={89} width={236} height={131} />
        </clipPath>
        <g clipPath="url(#studio-main)">
          <rect x={521} y={89} width={236} height={131} fill="#0b1530" opacity={0.92} />
          <rect x={521} y={107} width={236} height={28} fill="#dc2626" />
          <text className="blink" x={639} y={129} textAnchor="middle" fontSize={23} fill="#fff" style={BEBAS}>● BREAKING ●</text>
          {nameLines.map((l, i) => (
            <text key={i} x={639} y={nameLines.length === 1 ? 172 : 160 + i * 24} textAnchor="middle" fontSize={nameSize} fill="#fff" style={BEBAS}>{l}</text>
          ))}
          <text x={639} y={213} textAnchor="middle" fontSize={24} fill="#fde047" style={BEBAS}>{verdict(S, T)}</text>
        </g>
      </g>

      {/* two big numbers on the red side screens */}
      <Panel x={392} y={149} w={113} h={80} label={left.label} value={left.value} color="#fff" />
      <Panel x={772} y={149} w={115} h={80} label="APPROVAL" value={`${T.approval}%`} color={aprColor} />
    </>
  );
}

const room: RoomDef = {
  id: "studio",
  name: "LJR Studios",
  width: 1260,
  floorY: 475,
  spawnX: 1060,
  doors: [
    { x: 80, to: "hub", label: "Main Street" },
    { x: 1195, to: "press", label: "Press Room" },
  ],
  blurb: (ctx) => {
    const M = ctx.team.manager;
    const v = show(ctx).variant;
    if (v === "collapse") return `ON AIR: Rick is staging an intervention for ${M}. It turns violent.`;
    if (v === "frenzy") return `ON AIR: ${M} is making waiver claims during an interview about making waiver claims.`;
    if (v === "roll") return `ON AIR: Rick is trying to say one nice thing about ${M}. It's not going well.`;
    return `ON AIR: ${M} is standing right there and nobody in the studio can see them.`;
  },
  npcs: people,
  script: scene,
  Background,
};

export default room;
