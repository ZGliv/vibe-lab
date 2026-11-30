import "./stadium.css";
import { Character, cast, gmLook, playerLook, teamHue } from "../Character";
import type { Beat, Mood, NpcSpec, Player, RoomCtx, RoomDef, Team } from "../types";

/* ------------------------------------------------------------------ */
/* Reading the real situation                                          */
/* ------------------------------------------------------------------ */

type Tier = "collapse" | "mid" | "dynasty";

const SIGN = { fontFamily: "var(--font-bebas), Impact, sans-serif" } as const;
const INK = "#0f172a";

const rec = (t: Team) => `${t.wins}-${t.losses}`;
const streakTag = (s: number) => (s > 0 ? `W${s}` : s < 0 ? `L${-s}` : "NO STREAK");
/** Ends a sentence on a name without doubling the period on "Jr." / "Sr.". */
const end = (n: string) => (n.endsWith(".") ? n : `${n}.`);

// Stage marks (room x). The scene lives between the tunnel and the truck/statue.
const X = { deb: 380, fan1: 610, coach: 820, visitor: 480, mascot: 230, gm: 720, star: 500, rival: 960, security: 460, statue: 1060 };

function read({ data, team }: RoomCtx) {
  const s = team.streak;
  const tier: Tier = team.effects.protest ? "collapse" : team.effects.bunting ? "dynasty" : "mid";
  const byRank = [...data.teams].sort((a, b) => a.rank - b.rank);
  const rival = byRank.find((t) => t.rank === team.rank - 1) ?? byRank.find((t) => t.rank === team.rank + 1) ?? null;
  const mine = data.stories.filter((st) => st.rosterId === team.rosterId);
  const latest = mine[0] ?? null;
  const dropped = [...new Set(mine.flatMap((st) => st.dropped))];
  const skill = team.players.filter((p) => p.pos !== "DEF");
  // Stories cover three NFL weeks and carry no date, so "new" needs proof of recency: the team made a move in the
  // last 7 days (team.moves) and its newest story is a signing, not a trade. Only then does he get "just got here" lines.
  const recent = latest && team.moves > 0 && latest.kind !== "trade" ? latest : null;
  const signed = recent?.added.map((name) => skill.find((p) => p.name === name)).find(Boolean) ?? null;
  // The player who walks in mid-interview: the newest signing if he is still rostered, else a starter.
  const star: Player | null = signed ?? skill.find((p) => p.starter) ?? skill[0] ?? null;
  const churn = team.effects.suitcases;
  // Other teams to take shots at: the leader (or runner-up if we lead) and the worst team that isn't us.
  const others = byRank.filter((t) => t.rosterId !== team.rosterId);
  const top = others[0] ?? team;
  const worst = others[others.length - 1] ?? team;
  return { s, L: -s, tier, rival, latest, dropped, star, isNew: !!signed, churn, top, worst };
}

/** Every name the jokes need, upper-cased where somebody is screaming it. */
function names(ctx: RoomCtx) {
  const r = read(ctx);
  const M = ctx.team.manager;
  return {
    ...r,
    M,
    MU: M.toUpperCase(),
    TOP: r.top.manager,
    TOPU: r.top.manager.toUpperCase(),
    WORST: r.worst.manager,
    WORSTU: r.worst.manager.toUpperCase(),
    gone: r.dropped[0] ?? null,
  };
}

/* ------------------------------------------------------------------ */
/* Cast: Deb, a fan and the coach on stage; everyone else barges in    */
/* ------------------------------------------------------------------ */

function npcs(ctx: RoomCtx): NpcSpec[] {
  const { team } = ctx;
  const { tier, L, rival, star, churn, gone, top, M, MU, TOP, TOPU, WORSTU } = names(ctx);
  const fx = team.effects;
  const crowd: Mood = tier === "collapse" ? "angry" : tier === "dynasty" ? "happy" : "neutral";
  const pick = <T,>(c: T, d: T, m: T) => (tier === "collapse" ? c : tier === "dynasty" ? d : m);
  const idleGm = team.moves === 0;

  const cast_: NpcSpec[] = [
    {
      id: "deb",
      name: "Deb",
      look: cast("deb"),
      x: X.deb,
      voice: "deb",
      mood: tier === "collapse" ? "smug" : "neutral",
      lines: pick(
        [`I've done war zones. War zones had snacks.`, `We're live, sir. Panic quieter.`, `If you see ${M}, sit on him. I need one quote.`],
        [`Winning teams are boring. Nobody cries on camera.`, `I'm contractually required to say the number.`, `He's fainted all afternoon. I stopped calling the medic.`],
        churn
          ? [`I've introduced so many new guys today I just say 'and him.'`, `If ${M} makes another move, I'm filing it under weather.`, `I don't need a roster. I need a revolving door cam.`]
          : [`I've done livelier shots from a parking garage.`, `Somebody riot. I'll split the bail.`, `If ${M} makes a move, tackle him. I need footage.`],
      ),
    },
    {
      id: "fan1",
      name: pick("Furious Fan", "Hammered Fan", "Bored Fan"),
      look: cast("fan"),
      x: X.fan1,
      facing: -1,
      voice: "fan",
      mood: crowd,
      lines: pick(
        [
          `${L} STRAIGHT. I'M NOT A FAN ANYMORE, I'M A HOSTAGE.`,
          `THIS BEER ISN'T FOR DRINKING. IT'S FOR ${MU}.`,
          top.effects.fireworks ? `${TOPU}'S FANS GET PARADES. WE GET THIS SHIT.` : `${TOPU}'S FANS GET TO SMILE. WE GET THIS SHIT.`,
        ],
        [`I'M NAMING MY FUCKING BOAT AFTER ${MU}! I DON'T HAVE A BOAT!`, `I DON'T KNOW THE RULES. I KNOW ${TOPU} IS CRYING.`, `SOMEBODY LIGHT ANOTHER FIREWORK! CLOSER!`],
        [
          `It's fine.`,
          idleGm
            ? `I came for a riot or a parade. I got ${M} refreshing the waiver wire and never clicking.`
            : `I came for a riot or a parade. I got ${M} refreshing the waiver wire with his mouth open.`,
          rival ? `Punching ${rival.manager} is the best thing that's happened here all year.` : `Wake me when ${M} does something. Anything. Even wrong.`,
        ],
      ),
    },
    {
      id: "coach",
      name: "Coach",
      look: cast("coach"),
      // In the collapse he stands between Deb and the fan so the right half of the field is free for the brawls.
      x: tier === "collapse" ? 520 : X.coach,
      facing: -1,
      voice: "coach",
      action: "showdown",
      mood: tier === "collapse" ? "angry" : tier === "dynasty" ? "panic" : "neutral",
      lines: pick(
        [
          `Think you can set a lineup better than ${M}? Tap me. The bar is on the floor.`,
          `I coach 'em. ${M} picks 'em. Put that on my tombstone.`,
          `Tackled two fans today. Best defense we've played all month.`,
        ],
        [`Don't. Say. The number.`, `Think you'd pick a better lineup than ${M}? Low fucking bar. Tap me.`, `Haven't changed my socks since this started. Don't tell the players.`],
        [
          team.rank === 12
            ? `Dead last and not even interesting about it.`
            : team.rank >= 9
              ? `Bottom of the table and not even interesting about it.`
              : team.rank <= 4
                ? `Top four and nobody in this building can feel it. That's a talent.`
                : `Middle of the table. Where coaches go to die slowly.`,
          `Tap me. One on one. At least one of us will feel something.`,
          churn ? `My depth chart is in pencil. ${M} took the eraser.` : `I wasn't asleep. I was resting my eyes on ${M}'s lineup.`,
        ],
      ),
    },
    tier === "dynasty"
      ? {
          // Tap-only in the dynasty: he stands by the tunnel and yells at whoever walks past.
          id: "visitor",
          name: "The Mascot",
          look: cast("mascot"),
          x: X.mascot,
          facing: 1,
          behavior: "idle",
          scale: 0.94,
          voice: "fan",
          mood: "happy",
          lines: [`YOU CAN'T FIRE ME! I'M A COSTUME! COSTUMES HAVE A UNION!`, `${TOPU}'S LINEUP LOOKS LIKE A RANSOM NOTE!`, `UNDERNEATH THIS HEAD IS A MAN WHO HATES ${WORSTU}.`],
        }
      : tier === "collapse"
        ? {
            id: "visitor",
            name: "Beer Vendor",
            look: cast("vendor"),
            x: X.visitor,
            scale: 0.95,
            offstage: true,
            voice: "janitor",
            mood: "angry",
            lines: [`WHERE'S ${MU}? I'VE GOT ONE LEFT.`, `Twelve bucks a beer. Free if you throw it at ${M}.`, `I'm not selling today. I'm reloading.`],
          }
        : {
            id: "visitor",
            name: "Grandma Dot",
            look: cast("granny"),
            x: X.visitor,
            scale: 0.82,
            offstage: true,
            voice: "fan",
            mood: churn ? "happy" : "angry",
            lines: churn
              ? [`${M} signs anybody. I want my turn.`, `I can kick. Sixty yards. Downhill. In 1971.`, `If ${TOP} calls, I'm a free agent, sweetie.`]
              : [`Where's the riot? I brought my good brick.`, `I took two buses for this. Nobody's even crying.`, `Call me when you're ${WORSTU}-bad.`],
          },
    {
      id: "gm",
      name: M,
      role: "GM",
      look: gmLook(team),
      x: tier === "dynasty" ? X.statue - 80 : X.gm,
      offstage: true,
      voice: "gm",
      mood: tier === "collapse" ? "panic" : tier === "dynasty" ? "smug" : "neutral",
      lines: pick(
        [
          `No comment. No questions. No refunds.`,
          gone ? `${gone} will thank me one day. From another team.` : `Losing builds character. I have so much fucking character.`,
          fx.trucks ? `That truck is for equipment. Moving equipment. Far away.` : `This is my field. Get off it.`,
        ],
        [
          `Say it with me: genius.`,
          fx.statue ? `I want the statue bigger. And pointed at ${TOP}.` : `Luck is just skill you're too dumb to see.`,
          gone ? `${gone}? Never heard of him.` : `Patience. Look it up. I invented it.`,
        ],
        churn
          ? [`I don't make moves. I make waves. And moves. So many moves.`, gone ? `Cutting ${gone} was tough. For ${end(gone)}` : `Every roster spot is a revolving door if you believe.`, `Loyalty is a two-way street. I'm one-way.`]
          : [
              idleGm ? `Patience is a strategy. Look it up. I didn't.` : `I made a move this week. Where's my parade?`,
              `I'm not passive. I'm decisively waiting.`,
              gone ? `Cutting ${gone} was tough. For ${end(gone)}` : `My best move is the one I haven't made.`,
            ],
      ),
    },
  ];

  if (star) {
    cast_.push({
      id: "star",
      name: star.name,
      role: star.pos,
      look: playerLook(star, team),
      x: X.star,
      offstage: true,
      voice: "player",
      mood: tier === "collapse" ? "sad" : tier === "dynasty" ? "happy" : "neutral",
      lines: pick(
        [
          `Is this the line for getting traded? Please say yes.`,
          `${M} sets a lineup like a raccoon defusing a bomb.`,
          churn ? `I sleep in my cleats with my bag packed.` : `${M} sent me a thumbs-up emoji. That was the whole meeting.`,
        ],
        [`Don't jinx it. Coach goes down at the number.`, `We win in spite of ${M}. Write that on the statue.`, `${M} calls it 'the process.' The process is me.`],
        [
          `Am I starting? Nobody tells me shit.`,
          `Playing for ${M} is like playing for a screensaver.`,
          churn ? `My bag lives by the door.` : `${M} sent me a thumbs-up emoji. That was the whole meeting.`,
        ],
      ),
    });
  }

  // The rival: the next team up the table (or down, for the leader). Churn mid has no room for him.
  if (rival && !(tier === "mid" && churn)) {
    cast_.push({
      id: "rival",
      name: rival.manager,
      role: "Rival GM",
      look: gmLook(rival),
      x: X.rival,
      offstage: true,
      voice: "gm",
      mood: "smug",
      lines: pick(
        [`I'm not here to gloat. I'm here to film it.`, `${L} straight? I'd frame that.`, `Don't mind me. I'm just here to watch ${M} lose in person.`],
        [`Enjoy it, ${M}. Luck runs out.`, `I'm not jealous. I'm studying the crime scene.`, `I'm only here because your parking's free. Nobody uses it.`],
        [`I'm right next to you in the standings and I still forget you exist.`, `This place has the energy of a waiting room.`, `Tell ${M} I said nothing. He'll get it.`],
      ),
    });
  }

  if (tier === "collapse") {
    cast_.push({
      id: "security",
      name: "Security",
      look: cast("security"),
      x: X.security,
      offstage: true,
      voice: "coach",
      mood: "angry",
      lines: [`I tackle first. Questions never.`, `Four fans and one reporter removed. Productive day.`, `Somebody yelled 'riot'. I heard 'overtime'.`],
    });
  }

  return cast_;
}

/* ------------------------------------------------------------------ */
/* The scene: Deb's live report, wrecked by whoever walks in           */
/* ------------------------------------------------------------------ */

// Fight beats move people: the attacker ends 120 past the loser's spot on the side he came from and the loser lands 50
// the other way. The `to` marks below are picked so nobody lands on somebody else (fan1 holds 610 and the coach 820,
// 520 in the collapse, unless the script moves them).
const MARK = {
  // Coach at 520 here. star 1020 -> gm 780: star 900, gm 730. vendor 200 -> rival 1000: vendor 880, rival 1050.
  // security 250 -> deb 380: security 260, deb 430.
  collapse: { visitor: 200, gm: 780, star: 1020, rival: 1000, security: 250 },
  // The star stands on the far side of the coach so the fainting coach (head at ~670) never lands under him.
  dynasty: { star: 950, rival: 1100 },
  // star 940 -> gm 220: star 340, gm 170. fan1 610 -> rival 1060: fan1 940, rival 1110.
  mid: { deb: 500, visitor: 330, gm: 220, star: 940, rival: 1060 },
  // gm 920 -> star 1060: gm 940, star 1110. coach 820 -> gm 940: coach back on 820, gm 990.
  churn: { visitor: 250, gm: 920, star: 1060 },
};

function script(ctx: RoomCtx): Beat[] {
  const { team } = ctx;
  const { tier, s, L, rival, star, isNew, churn, gone, worst, M, MU, TOP, TOPU, WORST } = names(ctx);
  const fx = team.effects;
  const S = String(s);
  const has = (on: unknown, ...b: Beat[]) => (on ? b : []);
  // Somebody to gloat at who isn't the rival himself.
  const rivalIsWorst = !!rival && rival.rosterId === worst.rosterId;

  // The loop runs forever and visitors join mid-scene: no greetings, no sign-offs, the end flows into the start.

  if (tier === "collapse") {
    // Premise: Deb insists the shot is under control while it burns. The GM's own player decks him, the beer vendor
    // saves his beer for the gloating rival, and in the end security takes out the only professional there: Deb.
    const m = MARK.collapse;
    const quake = fx.fire ? ("quake" as const) : undefined;
    const beerTarget = rival ? "rival" : "gm";
    return [
      { who: "deb", text: `...and I can confirm the ${team.name} sideline is completely under control.` },
      {
        who: "fan1",
        do: "shake",
        fx: quake,
        text: fx.fire
          ? `DEB. THE UPPER DECK IS ON FIRE.`
          : fx.trucks
            ? `Deb, there's a moving truck parked on the forty.`
            : `Deb, they're booing the hot dog guy. He's crying into the mustard.`,
      },
      { who: "visitor", do: "enter", to: m.visitor, text: `${L} STRAIGHT, ${MU}! I'M NOT SELLING THIS BEER. I'M THROWING IT.` },
      {
        who: "gm",
        do: "enter",
        to: m.gm,
        text: fx.fire
          ? `I'm not fleeing. I'm evacuating my dignity. It fits in one box.`
          : fx.trucks
            ? `I'm not leaving. I'm loading the truck with my dignity. It's a small box.`
            : `Relax. ${L} losses isn't a streak. It's a vibe.`,
      },
      ...has(
        star,
        {
          who: "star",
          do: "enter",
          to: m.star,
          text: isNew
            ? fx.fire
              ? `I just got here. Is it always on fire?`
              : `I just got here. Why is everyone crying?`
            : `Boss, the guys took a vote. I lost, so I'm the one telling you.`,
        },
        {
          who: "star",
          do: "fight",
          with: "gm",
          text: gone
            ? `That's for ${gone}, you fuck.`
            : churn
              ? `You packed my bag before I unpacked it.`
              : `You couldn't set a lineup if the app did it for you.`,
        },
        { who: "coach", do: "cheer", text: `Finally. Somebody on this team hit something.` },
        { who: "star", do: "exit", text: `I'm gonna go stand near ${TOP}'s guys. Maybe it's contagious.` },
      ),
      ...has(rival, {
        who: "rival",
        do: "enter",
        to: m.rival,
        text: fx.fire
          ? `I brought marshmallows. Don't mind me.`
          : fx.trucks
            ? `I'm here to make an offer on the truck. Not the team. Just the truck.`
            : `I drove over just to watch ${M} lose in person. TV doesn't do it justice.`,
      }),
      { who: "visitor", do: "fight", with: beerTarget, text: rival ? `THAT BEER WAS FOR ${MU}. BUT YOU WERE SMILING.` : `BEER'S ON ME, ${MU}. ALL OF IT.` },
      ...has(star || !rival, { who: "gm", do: "getup", text: rival ? `See? The fans are on my side now.` : `...It was a light beer. I'll take it.` }),
      {
        who: "gm",
        do: "exit",
        text: fx.fire ? `I'M NOT FIRED, I'M EVACUATING!` : fx.trucks ? `HOLD THE TRUCK!` : `NO QUESTIONS! NO REFUNDS! NO EYE CONTACT!`,
      },
      { who: "visitor", do: "exit", text: `HEY ${MU}! I'VE GOT ONE LEFT!` },
      ...has(
        rival,
        { who: "rival", do: "getup", text: `Worth it. I'd eat a beer a week to watch ${M} lose like this.` },
        { who: "rival", do: "exit" },
      ),
      { who: "deb", do: "shake", fx: quake, text: `WE! ARE! STILL! LIVE!` },
      { who: "security", do: "enter", to: m.security },
      { who: "security", do: "fight", with: "deb", text: `Ma'am, the broadcast is over. It was over at ${L} straight.` },
      { who: "security", do: "exit", text: `Area secure.`, pause: 600 },
      { who: "deb", do: "getup", text: `...where was I.` },
    ];
  }

  if (tier === "dynasty") {
    // Premise: the coach faints every time anyone says the streak out loud. Everyone says it. Deb counts the faints
    // like she's reading the weather.
    const m = MARK.dynasty;
    const statue = fx.statue;
    const ahead = !!rival && rival.rank < team.rank;
    return [
      { who: "deb", text: `...a team that has now won ${S} straight.` },
      { who: "coach", do: "fall", pause: 600 },
      { who: "coach", do: "getup", text: `Deb. Do not say the fucking number. The number can hear you.` },
      ...has(
        star,
        { who: "star", do: "enter", to: m.star, text: isNew ? `Just got here! Is it true we've won ${S} straight?` : `Coach! Is it still ${S} straight?` },
        { who: "coach", do: "fall", pause: 700 },
        { who: "deb", text: `Two.` },
        {
          who: "star",
          do: "exit",
          text: churn ? `Relax. We win in spite of ${M}'s waiver claims.` : `Relax. We don't let ${M} touch anything after Wednesday.`,
        },
      ),
      { who: "gm", do: "enter", text: statue ? `Deb! Has anyone seen my statue? I want a photo with me.` : `Where's my statue? I was PROMISED a fucking statue!` },
      ...(rival
        ? ([
            { who: "rival", do: "enter", to: m.rival, text: ahead ? `Cute streak, ${M}. You're still behind me.` : `Luck runs out, ${M}. And I'm right behind you.` },
            { who: "gm", do: "fight", with: "rival", text: ahead ? `Behind THIS, asshole.` : `Luck THIS, asshole.` },
          ] as Beat[])
        : ([{ who: "gm", do: "shake", text: `${WORST} will never get a statue. Write that down, Deb.` }] as Beat[])),
      { who: "coach", do: "getup", text: `I'm up. Nobody say anything with a number in it.` },
      { who: "gm", do: "cheer", fx: fx.fireworks ? "quake" : "flash", text: `${S}! SAY IT WITH ME, COACH! ${S}!` },
      { who: "coach", do: "fall", pause: 900 },
      { who: "deb", text: !star ? `Two.` : rival ? `Three. Somebody check on the rival.` : `Three. Somebody get the smelling salts.` },
      ...has(
        rival,
        { who: "rival", do: "getup" },
        {
          who: "rival",
          do: "exit",
          text: rivalIsWorst ? `Enjoy it. I'll be here when it ends. With snacks.` : `Fine. I'm gonna go beat up ${WORST}. I need a win somewhere.`,
        },
      ),
      { who: "gm", do: "exit", text: statue ? `Say it with me: genius. I'm gonna go stare at myself.` : `Say it with me: genius.`, pause: 500 },
      { who: "coach", do: "getup", text: `...Did somebody say a number?` },
    ];
  }

  if (churn) {
    // Premise: nobody, the fans included, knows who is on this team anymore. The GM cuts his own player mid-interview,
    // signs a grandma on the spot, and the coach finally tackles somebody: his own GM.
    const m = MARK.churn;
    return [
      { who: "deb", text: `Sir, one more time. How are we feeling about ${team.name}?` },
      { who: "fan1", do: "shake", text: `I don't know, Deb. I don't know who's even ON this team anymore.` },
      { who: "deb", text: `Nobody does. ${M} made ${team.moves} moves this week.` },
      ...has(star, { who: "star", do: "enter", to: m.star, text: isNew ? `I just got here. Where do I put my bag?` : `Boss? Do I unpack or not?` }),
      { who: "gm", do: "enter", to: m.gm, text: `Don't unpack. Don't even sit down. I've got a claim in and a guy in a cab.` },
      ...has(
        star,
        { who: "star", text: `Cool. I'll be on waivers by kickoff.` },
        { who: "gm", do: "fight", with: "star", text: `Sorry. Reflex. I see a roster spot, I clear it.` },
      ),
      { who: "visitor", do: "enter", to: m.visitor, text: `Is this where ${M} signs people? I can still kick!` },
      { who: "gm", do: "jump", text: `SIGNED! Welcome to the team, sweetheart!` },
      { who: "coach", do: "fight", with: "gm", text: gone ? `That's for ${end(gone)} And my depth chart.` : `That's for my depth chart.` },
      { who: "visitor", do: "cheer", text: `Do I start?!` },
      ...has(star, { who: "star", do: "getup", text: `Told you. Waivers by kickoff.` }, { who: "star", do: "exit" }),
      { who: "gm", do: "getup", text: `Grandma, you're cut. Nothing personal. It's a process.` },
      { who: "visitor", do: "exit", text: `FINE! I'M GONNA GO GET SIGNED BY ${TOPU}! HE WINS!` },
      { who: "gm", do: "exit", text: `Deb, hold my spot. I'm gonna go claim the coach.` },
    ];
  }

  // Premise: the team is so beige nobody can feel anything. Deb begs for any emotion and the coach falls asleep on
  // cue. His own player decks the GM just to feel something, the bored fan follows up on the rival, and the coach
  // wakes up having missed all of it.
  const m = MARK.mid;
  const debAnswer =
    s === -1
      ? `It's one loss. Riots start at three.`
      : s === -2
        ? `It's two losses. Riots start at three.`
        : s === 1
          ? `It's one win. Fireworks start at five, dipshit.`
          : s === 2
            ? `It's two. Fireworks start at five, dipshit.`
            : `Nothing has happened here. Ever.`;
  return [
    { who: "deb", text: `Sir, one more time. How are we feeling about ${team.name}?` },
    { who: "fan1", do: "shake", text: `...Woo?` },
    { who: "deb", do: "walk", to: m.deb, text: `Give me anything. Rage. Hope. A wet fart.` },
    { who: "coach", do: "fall", pause: 900 },
    {
      who: "visitor",
      do: "enter",
      to: m.visitor,
      text: s < 0 ? `I heard there was a riot! I brought my good brick!` : s > 0 ? `I heard there's a streak! I took two buses!` : `I heard there was drama!`,
    },
    { who: "deb", text: debAnswer },
    { who: "visitor", do: "exit", text: `Call me when you're ${WORST}-bad. That's a fucking show.` },
    {
      who: "gm",
      do: "enter",
      to: m.gm,
      text: team.moves === 0 ? `Deb! Huge news! I'm thinking about a waiver claim.` : `Deb! I made a move this week! Somebody react!`,
    },
    ...has(
      star,
      { who: "star", do: "enter", to: m.star, text: isNew ? `I just got here. Am I starting? Nobody tells me shit.` : `Am I starting this week? Nobody tells me shit.` },
      { who: "star", do: "fight", with: "gm", text: `Sorry, boss. I just wanted to feel something.` },
      { who: "deb", do: "cheer", text: `FINALLY. EMOTION.` },
    ),
    ...(rival
      ? ([
          { who: "rival", do: "enter", to: m.rival, text: `I drove over to gloat at ${M}. Somebody already did it for me?` },
          { who: "fan1", do: "fight", with: "rival", text: `Huh. So THAT'S what a feeling is.` },
        ] as Beat[])
      : ([{ who: "fan1", do: "jump", text: `Huh. I felt something. Gas, probably.` }] as Beat[])),
    ...has(star, { who: "star", do: "exit", text: `Back to the bench. At least the bench has a plan.` }),
    ...has(star, {
      who: "gm",
      do: "getup",
      text: team.moves === 0 ? `Love the passion. Claim's in! ...How do I check if a claim is in?` : `Love the passion. That's culture. I built that.`,
    }),
    ...has(
      rival,
      { who: "rival", do: "getup" },
      { who: "rival", do: "exit", text: rivalIsWorst ? `I'm going home. Losing to you would be boring.` : `I'm gonna go gloat at ${WORST}. At least that's a disaster.` },
    ),
    { who: "gm", do: "exit" },
    { who: "coach", do: "getup", text: `Wha— did I miss anything?` },
  ];
}

/* ------------------------------------------------------------------ */
/* Overlays: the ribbon board (verdict + team + record), and the       */
/* state object (truck or statue). Fire, tarps and fireworks are art.   */
/* ------------------------------------------------------------------ */

const SECTIONS = [
  { x: 250, y: 238, w: 92, h: 70 },
  { x: 960, y: 230, w: 100, h: 76 },
  { x: 560, y: 248, w: 96, h: 62 },
  { x: 1110, y: 228, w: 70, h: 74 },
  { x: 400, y: 214, w: 86, h: 40 },
  { x: 720, y: 246, w: 84, h: 62 },
];

function Tarp({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="#1e3a8a" stroke={INK} strokeWidth={2.5} rx={3} />
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1={x + w * f} y1={y + 3} x2={x + w * f + 4} y2={y + h - 3} stroke="#172554" strokeWidth={2} />
      ))}
    </g>
  );
}

function Flame({ x, y, s = 1, delay = 0 }: { x: number; y: number; s?: number; delay?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {[0, 1, 2].map((i) => (
        <circle key={i} className="smoke" cx={-6 + i * 6} cy={-48} r={12} fill="#334155" style={{ animationDelay: `${delay + i * 1.1}s` }} />
      ))}
      <path className="flame" d="M0 0 C-22 0 -26 -22 -12 -40 C-10 -28 -4 -26 -4 -34 C-4 -46 4 -56 6 -64 C10 -46 24 -36 22 -18 C21 -6 12 0 0 0 Z" fill="#f97316" stroke={INK} strokeWidth={2.5} style={{ animationDelay: `${delay}s` }} />
      <path className="flame" d="M0 -2 C-10 -2 -12 -14 -5 -24 C-3 -18 2 -18 2 -26 C8 -18 12 -12 10 -6 C9 -3 5 -2 0 -2 Z" fill="#fde047" style={{ animationDelay: `${delay + 0.2}s` }} />
    </g>
  );
}

/**
 * The LED ribbon on the upper-deck fascia: a one-word verdict, team, record, streak, repeated so it is in frame
 * wherever the camera is. (The verdict used to sit on the big board, which the watch-mode HUD covers.)
 */
function RibbonBoard({ team, tier }: { team: Team; tier: Tier }) {
  const text = `${bigWord(team, tier)}  •  ${team.name.toUpperCase()}   ${rec(team)}   ${streakTag(team.streak)}`;
  const size = Math.min(30, 470 / (text.length * 0.46));
  const color = tier === "collapse" ? "#f87171" : tier === "dynasty" ? "#fde047" : "#e2e8f0";
  return (
    <g>
      <rect x={130} y={156} width={1000} height={44} fill="#020617" stroke={INK} strokeWidth={3} />
      <g className={tier === "collapse" ? "stadium-flicker" : undefined}>
        {[380, 880].map((cx) => (
          <text key={cx} x={cx} y={178 + size * 0.36} textAnchor="middle" fontSize={size} fill={color} style={SIGN} letterSpacing={1.5}>
            {text}
          </text>
        ))}
      </g>
    </g>
  );
}

function bigWord(team: Team, tier: Tier) {
  const fx = team.effects;
  if (fx.fire) return "EVACUATE";
  if (fx.trucks) return "FOR SALE";
  if (tier === "collapse") return "BOOOOO";
  if (fx.statue) return "DYNASTY";
  if (fx.fireworks) return "PARADE";
  if (tier === "dynasty") return "BUZZING";
  if (fx.suitcases) return "WHO ARE YOU?";
  return "MEH";
}

function Background(ctx: RoomCtx) {
  const { team } = ctx;
  const { tier, s } = read(ctx);
  const fx = team.effects;
  const hue = teamHue(team);
  const tarps = tier === "collapse" ? (fx.fire ? 0 : fx.trucks ? 4 : 3) : tier === "mid" ? (s < 0 ? 2 : 1) : 0;

  return (
    <>
      <image href="/art/stadium.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />

      {/* Lighting mood */}
      {tier === "collapse" && <rect x={0} y={0} width={1260} height={540} fill="#7f1d1d" opacity={fx.fire ? 0.22 : 0.12} />}
      {tier === "dynasty" && <rect x={0} y={0} width={1260} height={400} fill="#facc15" opacity={0.08} />}
      {tier !== "dynasty" && <rect x={288} y={29} width={88} height={62} rx={6} fill="#0b1226" opacity={0.85} />}
      {tier === "collapse" && (
        <>
          <rect x={886} y={29} width={88} height={62} rx={6} fill="#0b1226" opacity={0.9} />
          <rect className="stadium-flicker" x={1074} y={2} width={98} height={64} rx={6} fill="#0b1226" />
        </>
      )}

      {/* Empty seats */}
      {SECTIONS.slice(0, tarps).map((sec, i) => (
        <Tarp key={i} {...sec} />
      ))}

      {/* Fireworks over the crowd (in the band the camera keeps in frame) */}
      {fx.bunting &&
        [
          [240, 128, "#f472b6"],
          [470, 118, "#fde047"],
          [800, 122, "#34d399"],
          [1030, 120, "#60a5fa"],
          [1190, 140, "#f97316"],
          [640, 230, "#fde047"],
        ]
          .slice(0, fx.fireworks ? 6 : 2)
          .map(([x, y, c], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              <g className="burst" style={{ animationDelay: `${i * 0.37}s` }}>
                {Array.from({ length: 12 }, (_, k) => {
                  const a = (k / 12) * Math.PI * 2;
                  return <line key={k} x1={Math.cos(a) * 8} y1={Math.sin(a) * 8} x2={Math.cos(a) * 30} y2={Math.sin(a) * 30} stroke={c as string} strokeWidth={3.5} strokeLinecap="round" />;
                })}
                <circle r={5} fill="#fff" />
              </g>
            </g>
          ))}

      <RibbonBoard team={team} tier={tier} />

      {/* Fire in the stands */}
      {fx.fire &&
        [
          [300, 300, 1.4],
          [610, 305, 1.1],
          [1010, 300, 1.5],
          [450, 250, 1],
          [1140, 296, 1.1],
          [770, 300, 1],
          [160, 230, 0.9],
        ].map(([x, y, sc], i) => <Flame key={i} x={x} y={y} s={sc} delay={i * 0.17} />)}
      {fx.trucks && !fx.fire && [[1010, 300, 0.9], [300, 300, 0.7]].map(([x, y, sc], i) => <Flame key={i} x={x} y={y} s={sc} delay={i * 0.3} />)}
      {fx.protest && <Flame x={789} y={360} s={0.55} />}

      {/* Bunting along the wall */}
      {fx.bunting && (
        <g>
          <path d="M232 330 Q 470 345 700 330 Q 940 345 1180 330" fill="none" stroke={INK} strokeWidth={2} />
          {Array.from({ length: 24 }, (_, i) => {
            const x = 240 + i * 39;
            const y = 331 + Math.sin(((x - 232) / 468) * Math.PI) * 8;
            return <path key={i} d={`M${x} ${y} l22 0 l-11 22 z`} fill={i % 2 ? "#facc15" : `hsl(${hue} 75% 45%)`} stroke={INK} strokeWidth={1.8} />;
          })}
        </g>
      )}

      {/* Statue on the wall, stage right: gold manager at 8 straight, scaffolding before that */}
      {fx.statue ? (
        <g>
          <rect x={X.statue - 50} y={300} width={100} height={96} fill="#ca8a04" stroke={INK} strokeWidth={3} />
          <rect x={X.statue - 58} y={292} width={116} height={12} fill="#eab308" stroke={INK} strokeWidth={3} />
          <text x={X.statue} y={344} textAnchor="middle" fontSize={24} fill={INK} style={SIGN}>
            {team.manager.toUpperCase()}
          </text>
          <g className="stadium-statue" transform={`translate(${X.statue} 293) scale(0.62)`} style={{ filter: "sepia(1) saturate(5) hue-rotate(-12deg) brightness(1.05) contrast(1.1)" }}>
            <Character look={gmLook(team)} />
          </g>
          <circle className="blink" cx={X.statue - 30} cy={190} r={3.5} fill="#fff" />
          <circle className="blink" cx={X.statue + 34} cy={230} r={3} fill="#fff" style={{ animationDelay: "0.6s" }} />
        </g>
      ) : (
        fx.bunting && (
          <g>
            <rect x={X.statue - 45} y={200} width={90} height={196} fill="none" stroke="#94a3b8" strokeWidth={3} />
            <path d={`M${X.statue - 45} 200 L${X.statue + 45} 396 M${X.statue + 45} 200 L${X.statue - 45} 396`} stroke="#94a3b8" strokeWidth={2} />
            <path d={`M${X.statue - 26} 300 C${X.statue - 26} 250 ${X.statue - 12} 222 ${X.statue} 220 C${X.statue + 12} 222 ${X.statue + 26} 250 ${X.statue + 26} 300 Z`} fill="#cbd5e1" stroke={INK} strokeWidth={2.5} />
            <rect x={X.statue - 50} y={300} width={100} height={96} fill="#e2e8f0" stroke={INK} strokeWidth={3} />
            <text x={X.statue} y={344} textAnchor="middle" fontSize={24} fill={INK} style={SIGN}>
              COMING SOON
            </text>
          </g>
        )
      )}

      {/* Relocation truck, stage right */}
      {fx.trucks && (
        <g transform="translate(930 296)">
          <rect x={0} y={0} width={180} height={88} rx={4} fill="#f8fafc" stroke={INK} strokeWidth={3} />
          <rect x={0} y={0} width={180} height={16} fill="#ea580c" stroke={INK} strokeWidth={3} />
          <text x={90} y={50} textAnchor="middle" fontSize={28} fill="#ea580c" style={SIGN}>
            RELOCATION
          </text>
          <text x={90} y={76} textAnchor="middle" fontSize={22} fill={INK} style={SIGN}>
            ONE WAY
          </text>
          <path d="M180 26 H222 L246 54 V88 H180 Z" fill="#ea580c" stroke={INK} strokeWidth={3} />
          <path d="M188 32 H218 L236 54 H188 Z" fill="#bae6fd" stroke={INK} strokeWidth={2.5} />
          {[34, 140, 216].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy={92} r={14} fill="#1e293b" stroke={INK} strokeWidth={3} />
              <circle cx={cx} cy={92} r={5} fill="#94a3b8" />
            </g>
          ))}
        </g>
      )}

      {/* Doors: locker room in the wall, gate to the parking lot by the end zone (the engine labels them) */}
      <g>
        <rect x={826} y={296} width={46} height={100} fill="#1e293b" stroke={INK} strokeWidth={3} />
        <rect x={832} y={304} width={34} height={92} fill="#0b1226" />
        <circle cx={860} cy={352} r={2.5} fill="#cbd5e1" />
      </g>
      <g>
        <rect x={1112} y={318} width={62} height={78} fill="#14532d" stroke={INK} strokeWidth={3} />
        {[1122, 1134, 1146, 1158].map((x) => (
          <line key={x} x1={x} y1={322} x2={x} y2={396} stroke="#4ade80" strokeWidth={1.5} opacity={0.6} />
        ))}
      </g>

      {/* Roster churn: a pile of suitcases at the tunnel */}
      {fx.suitcases &&
        Array.from({ length: Math.min(team.moves, 7) }, (_, i) => {
          const x = 30 + i * 26;
          const h = 26 + ((i * 7) % 3) * 6;
          const colors = ["#7c2d12", "#1d4ed8", "#9f1239", "#4d7c0f", "#6b21a8"];
          return (
            <g key={i}>
              <rect x={x} y={394 - h} width={24} height={h} rx={3} fill={colors[i % colors.length]} stroke={INK} strokeWidth={2} />
              <path d={`M${x + 7} ${394 - h} v-6 h10 v6`} fill="none" stroke={INK} strokeWidth={2} />
            </g>
          );
        })}
    </>
  );
}

function Foreground(ctx: RoomCtx) {
  const fx = ctx.team.effects;
  if (!fx.bunting) return null;
  const hue = teamHue(ctx.team);
  const count = fx.statue ? 46 : fx.fireworks ? 34 : 20;
  const colors = ["#facc15", "#f472b6", "#60a5fa", "#34d399", `hsl(${hue} 80% 55%)`];
  return (
    <g pointerEvents="none">
      {Array.from({ length: count }, (_, i) => (
        <g key={i} transform={`translate(${(i * 197 + 37) % 1260} ${-10 - ((i * 53) % 60)})`}>
          <rect className="stadium-confetti" width={7} height={11} fill={colors[i % colors.length]} style={{ animationDelay: `${-((i * 0.61) % 4.6)}s`, animationDuration: `${3.8 + ((i * 0.37) % 1.8)}s` }} />
        </g>
      ))}
    </g>
  );
}

/* ------------------------------------------------------------------ */

const room: RoomDef = {
  id: "stadium",
  name: "The Stadium",
  width: 1260,
  floorY: 470,
  spawnX: 400,
  charScale: 0.82,
  doors: [
    { x: 110, to: "hub", label: "Main Street" },
    { x: 849, to: "locker", label: "Locker Room" },
    { x: 1143, to: "tailgate", label: "The Lot" },
  ],
  blurb: (ctx) => {
    const { team } = ctx;
    const { tier, s, L } = read(ctx);
    if (team.effects.fire) return `${team.name} have lost ${L} straight. The stands are on fire. Deb is reporting live from the smoke.`;
    if (team.effects.trucks) return `${team.name} are ${rec(team)} after ${L} straight losses. A relocation truck is idling on the sideline.`;
    if (tier === "collapse") return `${team.name} have lost ${L} straight. Fans are storming the sideline.`;
    if (team.effects.statue) return `${team.name} have won ${s} straight. ${team.manager} is looking for his gold statue. The coach faints at the number.`;
    if (tier === "dynasty") return `${team.name} have won ${s} straight. The coach faints every time somebody says the number.`;
    if (team.effects.suitcases) return `${team.name} are ${rec(team)} with ${team.moves} moves this week. Suitcases are piling up at the tunnel.`;
    return `${team.name} are ${rec(team)}, rank ${team.rank}. Deb is begging the crowd to feel something.`;
  },
  npcs,
  script,
  Background,
  Foreground,
};

export default room;
