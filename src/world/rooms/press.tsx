import { cast, gmLook, playerLook } from "../Character";
import type { Beat, NpcSpec, Player, RoomCtx, RoomDef, Team } from "../types";

const FLOOR = 478;
/** Podium centre. The GM starts behind it; the PR guy waits beside it. */
const GM_X = 990;
const PR_X = 1110;
const DALE_X = 710;
const BRENDA_X = 820;
const FAINT_X = 890;
/*
 * Fight staging. The engine sends the attacker to 70 short of the loser, then lands the loser 50 further away
 * from the attacker and the attacker 120 back on their own side. A body lies head-first in the direction the
 * loser was FACING, about 250 long. So every fight is staged with the loser facing away from the attacker and
 * open floor beyond: the attacker waits at ATK_X, the loser stands at DOWN_X facing the press (right), and lands
 * with feet at ~350 and head at ~600, clear of the winner (~180) and of Dale (710).
 */
const ATK_X = 130;
const DOWN_X = 300;
/** Where Todd runs to cut in on a GM at DOWN_X: close enough to share the frame. */
const PR_CUT_IN = 520;
/** Collapse: the GM gets up at ~350 and staggers right to here, so he goes down at Dale's feet. */
const STAGGER_X = 420;
/** Mid: the GM runs down to beg for a punch with Rick on his right (so he faces the press); the starter hits
 *  him from ATK_X and he lands feet ~430, head ~620. */
const MID_GM_X = 380;
const MID_RICK_X = 540;
const SIGN = { fontFamily: "var(--font-bebas), Impact, sans-serif" } as const;
const INK = "#0f172a";

type Scene = "collapse" | "roll" | "churn" | "mid";

const ord = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
};
const uniq = (xs: string[]) => xs.filter((x, i) => xs.indexOf(x) === i);
/** A name that ends a sentence: "Kyle Pitts Sr." must not become "Kyle Pitts Sr..". */
const end = (name: string) => name.replace(/\.$/, "");
/** The real gap in a "releases X 15 minutes after signing him" headline, if there is one. */
const gapOf = (headline: string) => headline.match(/releases .+? (\d+ minutes|an hour|\d+ hours) after signing him/)?.[1];

/** What the data says about the followed team, and which press conference that earns them. */
function facts({ data, team }: RoomCtx) {
  const n = data.teams.length;
  const byRank = [...data.teams].sort((a, b) => a.rank - b.rank);
  const leader = byRank[0];
  const second = byRank[1] ?? leader;
  // The rival they get asked about: the leader, or whoever is chasing them if they ARE the leader.
  const rival: Team = leader.rosterId === team.rosterId ? second : leader;
  const others = data.teams.filter((t) => t.rosterId !== team.rosterId);
  const bottom = [...others].sort((a, b) => b.rank - a.rank)[0] ?? rival;
  const cold = [...others].sort((a, b) => a.streak - b.streak)[0] ?? rival;
  const mover = [...others].sort((a, b) => b.moves - a.moves || a.rank - b.rank)[0] ?? rival;
  const above = others.find((t) => t.rank === team.rank - 1) ?? leader;
  const stories = data.stories.filter((s) => s.rosterId === team.rosterId);
  const added = uniq(stories.flatMap((s) => s.added));
  const flip = stories.find((s) => s.headline.includes("after signing him") && s.dropped.length);
  // One real transaction to quote, so an add and a drop are never paired across two different moves.
  const swap = stories.find((s) => s.added.length && s.dropped.length);
  const lone = stories.find((s) => s.added.length || s.dropped.length);
  const real = team.players.filter((p) => p.pos !== "DEF");
  const fresh = added.map((name) => real.find((p) => p.name === name)).find(Boolean) as Player | undefined;
  // The manager's own starter, who turns on them. Never the fresh signing (he has his own part).
  const starters = real.filter((p) => p.starter && p.name !== fresh?.name);
  const pool = starters.length ? starters : real.filter((p) => p.name !== fresh?.name);
  const starter: Player | undefined = pool.length ? pool[team.rosterId % pool.length] : undefined;
  const churn = team.moves >= 3 || stories.length >= 3 || !!flip;
  const W = Math.max(0, team.streak);
  const L = Math.max(0, -team.streak);
  const moves = Math.max(team.moves, stories.length);
  const games = team.wins + team.losses;
  const pct = games ? team.wins / games : 0.5;
  // A losing record that isn't actively collapsing: nobody is even mad any more. Shapes the 'mid' scene.
  const dud = pct < 0.4;
  const scene: Scene =
    team.streak <= -3 || team.rank === n
      ? "collapse"
      : team.streak >= 3 || team.rank === 1
        ? "roll"
        : churn && fresh
          ? "churn"
          : pct >= 0.6
            ? "roll"
            : "mid";
  return { n, leader, rival, bottom, cold, mover, above, stories, swap, lone, flip, fresh, starter, churn, W, L, moves, dud, scene };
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
    if (f.dud) return `${team.manager} called a press conference to check if anyone is still mad. Nobody is still mad.`;
    return `${team.manager} is holding a press conference nobody asked for, about a team nobody is mad at.`;
  },

  npcs: (ctx) => {
    const { team } = ctx;
    const f = facts(ctx);
    const M = team.manager;
    const MU = M.toUpperCase();
    const R = f.rival.manager;
    const rank = ord(team.rank);
    const bad = f.scene === "collapse";
    const L = (lines: Record<Scene, string[]>) => lines[f.scene];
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
        lines: L({
          collapse: [
            `I write the headline first. Then I wait.`,
            `I've stepped over ${M} twice today. Professional courtesy.`,
            `Under control. Sure. Like a shopping cart going downhill.`,
          ],
          roll: [
            `I'll clap when something surprises me. I'll die first.`,
            `Thirty-four years on this beat. Never clapped once.`,
            `Winning teams give the worst quotes. Losers at least cry.`,
          ],
          churn: [
            `I stopped learning ${M}'s players' names. Saves time.`,
            `${f.moves} moves. That's not a roster, that's a bus stop.`,
            `Somebody tell the new kid not to unpack.`,
          ],
          mid: [
            `I'm only here for the donuts. Best thing ${M} has added all year.`,
            `${M} fake-fainted last week too. Same spot.`,
            `I've typed '${M}: fine' so many times my keyboard does it alone.`,
          ],
        }),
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
        lines: L({
          collapse: [
            `I don't ask questions. I ask follow-ups to questions you haven't survived yet.`,
            `${R} returns my calls. Just saying.`,
            `My spreadsheet has a column for ${M}'s excuses. It needs a second column.`,
          ],
          roll: [
            `I'm writing the downfall piece now. I'll fill in the date later.`,
            team.rank === 1
              ? `${R} is right behind ${M}. Nobody's told ${M}.`
              : `${R} is still ahead of ${M}. Nobody's told ${M}.`,
            `Applause is earned. ${M} keeps trying to invoice for it.`,
          ],
          churn: [
            `I keep a whiteboard of ${M}'s roster. In pencil.`,
            `${M} treats the waiver wire like a slot machine with worse odds.`,
            `My follow-up is: who are you?`,
          ],
          mid: [
            f.dud ? `${rank}. Nobody's mad. Mad is for teams with a pulse.` : `${rank}. I double-checked. Nobody's mad.`,
            `${f.above.manager} is ahead of you and doesn't know you exist.`,
            `${M} isn't a story. ${M} is a weather report.`,
          ],
        }),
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
        lines: L({
          collapse: [
            `${M} is done talking. You're up, intern.`,
            `Rule one: deny. Rule two: get water. There is no rule three.`,
            `I've said 'that's all the time we have' nine times today. Nobody leaves.`,
          ],
          roll: [
            `${M} wants a standing ovation. I'm doing my best, which is one guy.`,
            `My job is to stop ${M} saying 'dynasty'.`,
            `${M} is out of applause. You're up, intern.`,
          ],
          churn: [
            `${M} is on waivers. You're up, intern.`,
            `I print new name tags every hour.`,
            `Every press release I write is already outdated.`,
          ],
          mid: [
            `${M} needs a reaction. You're up, intern.`,
            `My only job this week is stopping ${M} doing a backflip.`,
            `We pitched this presser to twelve outlets. Dale came. For donuts.`,
          ],
        }),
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
        lines: L({
          collapse: [
            `Everything is under control. Stop looking at me like that.`,
            `Losing builds character. I've got so much fucking character.`,
            `Who moved the floor? Todd, did you move the floor?`,
          ],
          roll: [
            `No applause necessary. Some applause is necessary.`,
            `${R}, I'm not coming. I'm already here.`,
            `I'd like a statue. Bronze. Life-size. Arms up.`,
          ],
          churn: [
            `Four minutes to waivers. Talk fast.`,
            `${f.fresh?.name ?? "The new guy"} is the piece. Don't ask what a piece is.`,
            `Loyalty is for people who don't refresh the app.`,
          ],
          mid: [
            `Somebody be mad at me. Please. I'll pay.`,
            `${f.above.manager} is a fraud. Quote me. Somebody quote me.`,
            `Getting punched is the most attention I've had all year.`,
          ],
        }),
      },
      {
        id: "rick",
        name: "Rick",
        role: "Heckler",
        look: cast("rick"),
        x: ATK_X,
        scale: 0.95,
        mood: "angry",
        offstage: true,
        voice: "rick",
        lines: L({
          collapse: [
            `I don't have a press pass. I have a VOICE.`,
            `FIRE ${MU} INTO THE SUN! THEN FIRE THE SUN!`,
            `I've seen better management at a gas station hot dog roller.`,
          ],
          roll: [
            `FRAUD! I'll say it lying down!`,
            `Lucky isn't a strategy, it's a fucking horoscope.`,
            `I'll be here the day it ends. With a lawn chair.`,
          ],
          churn: [
            `IT'S A ROSTER, NOT A FUCKING AIRBNB!`,
            `I got signed and cut in one sentence. New personal best.`,
            `One star. Would not get signed again.`,
          ],
          mid: [
            `I want a meltdown or my money back. I didn't pay. Still.`,
            `This team is a fucking dial tone.`,
            `I'm not wasting a punch on a team in ${rank} place.`,
          ],
        }),
      },
    ];
    // In churn the new signing plays the player who turns on M, so the starter sits it out.
    if (f.starter && f.scene !== "churn") {
      npcs.push({
        id: "star",
        name: f.starter.name,
        role: "Starter",
        look: playerLook(f.starter, team),
        x: ATK_X,
        facing: 1,
        offstage: true,
        mood: "angry",
        voice: "player",
        lines: L({
          collapse: [
            `I start for ${M}. Every week. Against my will.`,
            `Trade me to ${R}. I'd rather ride their bench than start for you.`,
            `You set this lineup with your fucking elbow.`,
          ],
          roll: [
            `I did the work. ${M} did the clicking.`,
            `When we win, it's me. When we lose, it's ${M}. Write that down.`,
            `Put my name on the statue. Small font is fine for ${M}.`,
          ],
          churn: [],
          mid: [
            `${M} isn't bad enough to hate. That's worse.`,
            `${M} starts me and nobody notices. Like a screensaver.`,
            `Punched ${M} once. Best play of the season.`,
          ],
        }),
      });
    }
    if (f.scene === "churn" && f.fresh) {
      npcs.push({
        id: "guy",
        name: f.fresh.name,
        role: "Just signed",
        look: playerLook(f.fresh, team),
        x: ATK_X,
        facing: 1,
        offstage: true,
        mood: "panic",
        voice: "player",
        lines: [
          `Just signed. Should I unpack? Everyone says don't.`,
          `${M} called me 'the piece.' The piece of what?`,
          `My locker name tag is written on tape.`,
        ],
      });
    }
    return npcs;
  },

  // A loop with no start or end: every variant opens on the GM walking out to the podium and its
  // last beat hands straight back to that entrance (the engine walks walk-ons off and resets marks).
  script: (ctx) => {
    const { team } = ctx;
    const f = facts(ctx);
    const M = team.manager;
    const MU = M.toUpperCase();
    const R = f.rival.manager;
    const S = f.starter?.name ?? "";
    const has = !!f.starter;
    const b: Beat[] = [];
    const beat = (x: Beat) => b.push(x);
    /** Only when M has a starter to cast. Every beat that needs him (or his punch) goes through here. */
    const st = (x: Beat) => has && b.push(x);
    /** Only when there is no starter: the fallback that keeps the scene whole. */
    const nost = (x: Beat) => !has && b.push(x);

    if (f.scene === "collapse") {
      // Premise: M insists everything is under control; Dale already filed "M Faints At Podium" and calmly
      // waits for the facts to catch up. Everyone else, including M's own starter, just helps it along.
      const sw = f.swap;
      const lone = f.lone;
      beat({ who: "gm", do: "enter", to: GM_X, fx: "flash", text: `I've had some water. Everything is under control.` });
      beat({ who: "dale", text: `Great. I already filed "${M} Faints At Podium." Just waiting on you.` });
      beat({
        who: "brenda",
        text:
          f.L >= 2
            ? `You've lost ${f.L} straight. Is "control" a guy you got off waivers?`
            : team.rank === f.n
              ? `Dead last. Is "control" a guy you got off waivers?`
              : `${team.wins}-${team.losses}. Is "control" a guy you got off waivers?`,
      });
      beat({
        who: "brenda",
        text: sw
          ? `You cut ${sw.dropped[0]} for ${end(sw.added[0])}. Was that also control?`
          : lone?.added.length
            ? `Your big fix was signing ${end(lone.added[0])}. Was that also control?`
            : lone
              ? `You dropped ${end(lone.dropped[0])} for nobody. Was that also control?`
              : `Zero moves while it burned. Was that a plan or a nap?`,
      });
      st({ who: "star", do: "enter", to: ATK_X, text: `I start for you every week and I would like that to stop.` });
      beat({
        who: "gm",
        do: "walk",
        to: DOWN_X,
        text: has ? `Hear that? Passion! Tell them about our culture, ${S}!` : `I'm coming down there. Look in my eyes. CONTROL.`,
      });
      st({ who: "star", text: `The culture is losing. I'd like to transfer out of the fucking culture.` });
      beat({ who: "pr", do: "run", to: PR_CUT_IN, text: `Great energy! That's all the time we—` });
      beat({ who: "gm", text: `Todd. I am FINE. Sit down.` });
      beat({ who: "pr", do: "walk", to: PR_X, text: `Sitting. Way over here. Outside the blast radius.` });
      nost({ who: "rick", do: "enter", to: ATK_X, fx: "quake", text: `FIRE THIS DUMBASS INTO THE FUCKING SUN!` });
      beat({ who: has ? "star" : "rick", do: "fight", with: "gm", text: has ? `That's the culture.` : `Somebody had to.` });
      st({ who: "star", do: "exit", text: `Trade me anywhere. Even to ${end(f.bottom.manager)}.` });
      st({ who: "rick", do: "enter", to: ATK_X + 30, fx: "quake", text: `I DROVE HERE TO PUNCH ${MU} AND SOMEBODY ALREADY DID IT?` });
      beat({ who: "rick", do: "exit", text: `Fine. I'll go yell at ${R} for being happy.` });
      beat({ who: "gm", do: "getup", text: `Still... under... control.` });
      beat({ who: "gm", do: "walk", to: STAGGER_X, text: `Nobody's getting fired. I'm in complete, total, extreme contr—` });
      beat({ who: "gm", do: "fall", fx: "flash", pause: 900 });
      beat({ who: "dale", text: `Didn't have to change a word.` });
    } else if (f.scene === "roll") {
      // Premise: M calls pressers purely to be applauded. Nobody claps, M's own starter does all the work
      // (including flattening Rick) while M takes the credit. The only applause comes when M storms off.
      const W = f.W >= 2;
      const top = team.rank === 1;
      const opener = W ? `${f.W} straight.` : top ? `First place.` : `${team.wins}-${team.losses}.`;
      const rv = f.rival;
      beat({ who: "gm", do: "enter", to: GM_X, fx: "flash", pause: 900, text: `${opener} Please. Hold your applause.` });
      beat({ who: "dale", text: `Holding it.` });
      beat({
        who: "brenda",
        text: top
          ? `${R} is ${rv.wins}-${rv.losses} and not holding pressers. What are you scared of?`
          : `${R} is ahead of you and not holding pressers. What are you scared of?`,
      });
      beat({ who: "gm", do: "spin", text: `Scared? ${R}'s lineup looks like it was drafted by autocorrect.` });
      beat({ who: "gm", text: `Todd. Start the applause. People need a leader.` });
      beat({ who: "pr", do: "cheer", text: `Woo.` });
      st({ who: "star", do: "enter", to: ATK_X, text: `Nobody's clapping because I did all of it.` });
      st({ who: "gm", text: `${S}, buddy. We talked about this. You're staff.` });
      beat({ who: "rick", do: "enter", to: DOWN_X, fx: "quake", text: `LUCKY FUCKING FRAUD! ENJOY IT WHILE IT LASTS!` });
      st({ who: "star", do: "fight", with: "rick", text: `See? I do everything around here.` });
      st({ who: "gm", text: `Put THAT on my statue.` });
      st({ who: "star", text: `You pressed "save," you smug fuck.` });
      nost({ who: "rick", do: "exit", text: `I'll be outside! With a lawn chair! For when it ends!` });
      beat({ who: "brenda", fx: "flash", pause: 600, text: W ? `And when the streak ends?` : top ? `And when you're not first?` : `And when the wins dry up?` });
      beat({ who: "gm", do: "shake", text: W ? `...Ends?` : top ? `...Not first?` : `...Dry up?` });
      beat({
        who: "dale",
        text:
          f.cold.streak <= -2
            ? `It ends, champ. Ask ${end(f.cold.manager)}. Lost ${-f.cold.streak} straight.`
            : `It ends, champ. It always fucking ends.`,
      });
      beat({ who: "gm", do: "exit", text: `I DON'T HAVE TO LISTEN TO THIS. I'M BELOVED!` });
      beat({ who: "dale", do: "cheer", text: `There. Now I'm clapping.` });
      st({ who: "rick", do: "getup", text: `Wait. Why are we clapping? Did the fraud lose?` });
    } else if (f.scene === "churn" && f.fresh) {
      // Premise: M churns the roster so hard M can't name a single player. Rick gets signed and cut in one
      // breath, the new signing gets cut live from the podium, punches his ex-manager on the way out, and M
      // ends up sprinting after him to sign him again.
      const p = f.fresh.name;
      const flip = f.flip;
      const gap = flip ? gapOf(flip.headline) : undefined;
      const gone = f.stories.find((s) => s.dropped.length)?.dropped[0];
      const mv = f.mover;
      const wk = team.moves;
      beat({ who: "gm", do: "enter", to: GM_X, fx: "flash", text: `Quick one. Waivers clear in four minutes.` });
      beat({
        who: "dale",
        text: wk >= 2 ? `${wk} moves this week. Name one guy on your team.` : `${f.moves} moves. Name one guy on your team.`,
      });
      beat({
        who: "gm",
        text:
          mv.moves === 0
            ? `I out-moved the whole league. ${R} is scared of the add button.`
            : wk > mv.moves
              ? `I out-moved ${mv.manager}, and that psycho adds guys just to feel something.`
              : wk === mv.moves
                ? `I'm only tied with ${mv.manager}. That psycho adds guys just to feel something.`
                : `${mv.manager} has more moves than me. Go bother that lunatic.`,
      });
      beat({ who: "rick", do: "enter", to: 560, fx: "quake", text: `Sign me! I've got a heartbeat and no pride!` });
      beat({ who: "gm", text: `Signed. Aaand cut. Next question.` });
      beat({ who: "rick", do: "exit", text: `IT'S A ROSTER, NOT A FUCKING AIRBNB!` });
      beat({ who: "guy", do: "enter", to: ATK_X, text: `Hi! You just signed me. Where do I sit?` });
      beat({ who: "gm", do: "shake", text: `Todd, who let a reporter in?` });
      beat({ who: "guy", do: "jump", text: `I'm on your TEAM, you absolute walnut.` });
      beat({ who: "gm", do: "walk", to: DOWN_X, text: `Are you press? Do I own you? Somebody get me a roster!` });
      beat({
        who: "brenda",
        text: flip
          ? gap
            ? `He is. So was ${end(flip.dropped[0])}. For ${gap}.`
            : `He is. So was ${end(flip.dropped[0])}. Then he wasn't.`
          : gone
            ? `He is. So was ${end(gone)}. Keep up.`
            : `He is. You signed him. With your own thumbs.`,
      });
      beat({ who: "gm", do: "cheer", fx: "flash", text: `Waivers cleared! ${p}, you've been released!` });
      beat({ who: "guy", do: "fight", with: "gm", text: `I'm a free agent now. Free agents do whatever the fuck they want.` });
      beat({ who: "brenda", text: `He's not on the roster. Legally, that's a fan incident.` });
      beat({ who: "dale", text: `Name one guy on your team. Now.` });
      beat({ who: "gm", text: `...${p}?` });
      beat({ who: "guy", do: "exit", text: `Wrong, dipshit. I'm getting claimed by ${R} out of spite.` });
      beat({ who: "gm", do: "getup", text: `Oh shit. I need a guy.` });
      beat({ who: "gm", do: "exit", text: `${p.toUpperCase()}! COME BACK! I'VE GOT A SPOT!` });
    } else {
      // Premise: nobody cares about M's team (if it's bad, nobody is even mad any more), so M escalates stunts
      // for attention: a fake faint (stepped over), a hot take (not printed), begging for a punch (Rick refuses).
      // When M's own starter finally flattens him, Brenda won't write it down and Dale was on his phone.
      // Staging: Rick enters on M's right so M faces the press when the starter hits him from the left, and the
      // next speaker after the punch is Brenda (right), because a speaker lying down still turns to the last one.
      const A = f.above.manager;
      const aMove = ctx.data.stories.find((s) => s.rosterId === f.above.rosterId && s.dropped.length);
      const take =
        aMove && aMove.added.length
          ? `Hot take: ${A} cut ${aMove.dropped[0]} for ${end(aMove.added[0])} and is AHEAD of me. Lock that fraud up!`
          : aMove
            ? `Hot take: ${A} dropped ${end(aMove.dropped[0])} for nobody and is AHEAD of me. Lock that fraud up!`
            : f.bottom.streak <= -2
              ? `Hot take: ${f.bottom.manager} lost ${-f.bottom.streak} straight and I'M the boring one?`
              : `Hot take: ${A} is a fraud. No evidence. That's how good my gut is.`;
      beat({ who: "gm", do: "enter", to: GM_X, text: `Okay. Hit me with the tough questions.` });
      beat({ who: "dale", text: `I'm only here for the donuts. Best thing you've added all year.` });
      beat({
        who: "brenda",
        text: f.dud
          ? `You're ${team.wins}-${team.losses}. Nobody's even mad anymore. Mad takes effort.`
          : `${ord(team.rank)} place. Is anyone, anywhere, mad about this team?`,
      });
      beat({ who: "gm", do: "walk", to: FAINT_X, text: `Nobody cares? Oh, you'll care about THIS.` });
      beat({ who: "gm", do: "fall", pause: 900 });
      beat({ who: "dale", text: `Step over, Brenda. It's a bit.` });
      beat({ who: "gm", do: "getup", text: take });
      beat({ who: "brenda", text: `Don't worry. Everything you say is off the record. Nobody prints it.` });
      st({
        who: "star",
        do: "enter",
        to: ATK_X,
        text: f.dud
          ? `I stopped being mad at you. Now I just quietly update my resume.`
          : `I'd love to be mad at you. You haven't given me shit to work with.`,
      });
      beat({ who: "gm", do: "run", to: MID_GM_X, text: `Then GET mad! Somebody hit me! It's content!` });
      beat({
        who: "rick",
        do: "enter",
        to: MID_RICK_X,
        fx: "quake",
        text: f.dud ? `I CAME TO RIOT AND IT'S A FUCKING WAITING ROOM!` : `BORING! I SKIPPED MY OWN BIRTHDAY FOR A BEIGE FUCKING WALL!`,
      });
      beat({ who: "rick", do: "exit", text: `Hit you? You're not worth the knuckles.` });
      st({ who: "star", do: "fight", with: "gm", text: `Fine. I'll do it. I'm on the payroll.` });
      st({ who: "brenda", text: `I saw that. I'm just not writing it down.` });
      st({ who: "gm", text: `Did anybody get that? Dale? DALE?` });
      beat({ who: "dale", pause: 700, text: `Sorry, I was on my phone. Did something happen?` });
    }
    return b;
  },

  Background: (ctx) => {
    const list = sponsors(ctx);
    // Two columns of panels with a plain light backdrop between them, so the GM's head and hoodie at the
    // podium read against something other than another dark-blue sponsor.
    const cols = [838, 1040];
    const PW = 98;
    const cells = [0, 1, 2].flatMap((r) => cols.map((x, c) => ({ r, c, x })));
    return (
      <>
        <image href="/art/press.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />

        <rect x={51} y={83} width={40} height={19} fill="#22c55e" stroke={INK} strokeWidth={1.5} />
        <text x={71} y={98} textAnchor="middle" fontSize={15} fill="#f0fdf4" style={SIGN}>EXIT</text>

        {/* Sponsor wall: six panels painted over the backdrop's blank ones (and its podium, replaced by ours). */}
        <rect x={830} y={27} width={430} height={266} fill="#1a3167" />
        <rect x={1050} y={290} width={60} height={36} fill="#304c7e" />
        <rect x={942} y={104} width={92} height={240} fill="#e2e8f0" stroke={INK} strokeWidth={2.5} />
        <rect x={942} y={104} width={92} height={10} fill="#facc15" stroke={INK} strokeWidth={2} />
        {cells.map(({ r, c, x }, i) => {
          const name = list[i % list.length];
          const y = 120 + r * 58;
          const dark = (r + c) % 2 === 0;
          return (
            <g key={i}>
              <rect x={x} y={y} width={PW} height={50} rx={3} fill={dark ? "#2563eb" : "#f1f5f9"} stroke={INK} strokeWidth={2.5} />
              <text
                x={x + PW / 2}
                y={y + 33}
                textAnchor="middle"
                fontSize={23}
                fill={dark ? "#fde047" : "#1e3a8a"}
                style={SIGN}
                textLength={Math.min(PW - 10, name.length * 8.5)}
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
