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

// Stage marks (room x). The scene lives between the tunnel and the truck/statue.
const X = { deb: 380, fan1: 610, coach: 820, visitor: 480, gm: 720, star: 500, rival: 960, statue: 1060 };

function read({ data, team }: RoomCtx) {
  const s = team.streak;
  const tier: Tier = team.effects.protest ? "collapse" : team.effects.bunting ? "dynasty" : "mid";
  const byRank = [...data.teams].sort((a, b) => a.rank - b.rank);
  const rival = byRank.find((t) => t.rank === team.rank - 1) ?? byRank.find((t) => t.rank === team.rank + 1) ?? null;
  const mine = data.stories.filter((st) => st.rosterId === team.rosterId);
  const latest = mine[0] ?? null;
  const dropped = [...new Set(mine.flatMap((st) => st.dropped))];
  const skill = team.players.filter((p) => p.pos !== "DEF");
  // The player who walks out mid-interview: this week's newest signing if he's still here, else a starter.
  const signed = latest?.added.map((name) => skill.find((p) => p.name === name)).find(Boolean) ?? null;
  const star: Player | null = signed ?? skill.find((p) => p.starter) ?? skill[0] ?? null;
  const churn = team.effects.suitcases;
  // Other teams to take shots at: the leader (or runner-up if we lead) and the worst team that isn't us.
  const others = byRank.filter((t) => t.rosterId !== team.rosterId);
  const top = others[0] ?? team;
  const worst = others[others.length - 1] ?? team;
  return { s, L: -s, tier, rival, latest, dropped, star, isNew: !!signed, churn, top, worst };
}

/* ------------------------------------------------------------------ */
/* Cast: Deb, a fan and the coach on stage; everyone else barges in    */
/* ------------------------------------------------------------------ */

function npcs(ctx: RoomCtx): NpcSpec[] {
  const { team } = ctx;
  const { tier, s, L, rival, star, dropped } = read(ctx);
  const M = team.manager;
  const fx = team.effects;
  const crowd: Mood = tier === "collapse" ? "angry" : tier === "dynasty" ? "happy" : "neutral";

  const cast_: NpcSpec[] = [
    {
      id: "deb",
      name: "Deb",
      look: cast("deb"),
      x: X.deb,
      voice: "deb",
      mood: tier === "collapse" ? "smug" : "neutral",
      lines: [
        `Deb, live from the ${team.name} sideline. Please stand behind me and don't touch anything.`,
        tier === "collapse" ? `I've done war zones. War zones had better snacks.` : tier === "dynasty" ? `Winning teams are boring. Nobody cries on camera.` : `I've done more exciting live shots from a parking garage.`,
        `If you see the GM, tackle him. I need a quote.`,
      ],
    },
    {
      id: "fan1",
      name: tier === "collapse" ? "Furious Fan" : tier === "dynasty" ? "Hammered Fan" : "Bored Fan",
      look: cast("fan"),
      x: X.fan1,
      facing: -1,
      voice: "fan",
      mood: crowd,
      lines:
        tier === "collapse"
          ? [`${L} STRAIGHT. I'M NOT A FAN ANYMORE. I'M A HOSTAGE.`, `MY FOAM FINGER HAS A BETTER APPROVAL RATING THAN ${M.toUpperCase()}.`, `I DIDN'T BRING THIS BEER TO DRINK.`]
          : tier === "dynasty"
            ? [`${s} IN A ROW! I'M NAMING MY FUCKING BOAT AFTER ${M.toUpperCase()}!`, `I DON'T KNOW THE RULES. I KNOW WINNING.`, `SOMEBODY LIGHT ANOTHER FIREWORK!`]
            : [`It's fine.`, `I came for a riot or a parade. I got a team doing its taxes.`, `Wake me up when ${M} does something.`],
    },
    {
      id: "coach",
      name: "Coach",
      look: cast("coach"),
      x: X.coach,
      facing: -1,
      voice: "coach",
      action: "showdown",
      mood: tier === "collapse" ? "angry" : tier === "dynasty" ? "panic" : "neutral",
      lines: [`Think you can pick a lineup better than ${M}? Tap me. One on one.`, `I coach 'em. He picks 'em. Put that on my tombstone.`],
    },
    {
      id: "visitor",
      name: tier === "dynasty" ? "The Mascot" : tier === "collapse" ? "Shirtless Guy" : "Riot Guy",
      look: cast(tier === "dynasty" ? "mascot" : "fan"),
      x: X.visitor,
      scale: 0.94,
      offstage: true,
      voice: "fan",
      mood: tier === "collapse" ? "angry" : "happy",
      lines: [`WHERE'S THE GM?!`, `I'M NOT LEAVING UNTIL SOMEBODY GETS FIRED. OR HUGGED.`, `SECURITY CAN'T CATCH WHAT SECURITY CAN'T SEE!`],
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
      lines: [
        tier === "collapse" ? `No comment. No questions. No refunds.` : tier === "dynasty" ? `Say it with me: genius.` : `I'm thinking about a waiver claim. Thinking HARD.`,
        dropped.length ? `${dropped[0]} will thank me one day. From another team.` : `Patience is a strategy. Look it up.`,
        fx.trucks ? `That truck is for equipment. Moving equipment. Away.` : `This is my field. Get off it.`,
      ],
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
      lines: [
        tier === "collapse" ? `Is this the line for getting traded?` : tier === "dynasty" ? `Don't jinx it. Coach will faint again.` : `Am I starting? Nobody tells me anything.`,
        `I just run where the clipboard points.`,
        team.moves >= 4 ? `${team.moves} moves in a week. I sleep with my bag packed.` : `${M} sent me a thumbs up emoji. That was the whole meeting.`,
      ],
    });
  }

  if (rival && tier !== "collapse") {
    cast_.push({
      id: "rival",
      name: rival.manager,
      role: "Rival GM",
      look: gmLook(rival),
      x: tier === "dynasty" ? 760 : X.rival,
      offstage: true,
      voice: "gm",
      mood: "smug",
      lines: [`Enjoy it, ${M}. Luck runs out.`, `I'm only here because your parking is free. Nobody uses it.`, `Nice stadium. Shame about the team in it.`],
    });
  }

  return cast_;
}

/* ------------------------------------------------------------------ */
/* The scene: Deb's live report, wrecked by whoever walks in           */
/* ------------------------------------------------------------------ */

function script(ctx: RoomCtx): Beat[] {
  const { team } = ctx;
  const { tier, s, L, rival, star, isNew, churn, dropped, top, worst } = read(ctx);
  const fx = team.effects;
  const M = team.manager;
  const S = String(s);
  const boom = fx.fire || fx.fireworks ? ("quake" as const) : undefined;

  // The player who walks out mid-interview and trashes his own GM. Roster churn turns it into the suitcase gag.
  const starWalk = (enter: string, ask: Beat, leave: string): Beat[] =>
    star
      ? [
          { who: "star", do: "enter", to: X.star, text: enter },
          churn ? { who: "deb", text: `There's a pile of suitcases by the tunnel. Is one of them yours?` } : ask,
          { who: "star", do: "exit", text: churn ? `It is now. ${M} packed it for me.` : leave },
        ]
      : [];

  // The loop runs forever and visitors join mid-scene: no greetings, no sign-offs, the end flows into the start.

  if (tier === "collapse") {
    // Premise: Deb insists the live shot is "under control" while the place falls apart around her; every attempt gets wrecked.
    return [
      { who: "deb", text: `...and I can confirm everything here at the ${team.name} sideline is under control.` },
      {
        who: "fan1",
        do: "shake",
        fx: boom,
        text: fx.fire ? `DEB. THE UPPER DECK IS ON FIRE.` : fx.trucks ? `Deb. There's a moving truck on the forty.` : `Deb, they're booing the hot dog guy now.`,
      },
      { who: "deb", text: `We're live, sir.` },
      { who: "visitor", do: "enter", text: `${L} STRAIGHT, ${M.toUpperCase()}! GIVE ME BACK MY FACE PAINT!` },
      { who: "coach", do: "fight", with: "visitor", text: `Not on my sideline, pal.` },
      { who: "visitor", do: "getup" },
      { who: "visitor", do: "exit", text: `EVEN ${worst.manager.toUpperCase()} HAS BETTER SECURITY!` },
      { who: "coach", do: "walk", to: X.coach, text: fx.fire ? `Somebody find me a hose. A big one.` : `Back to work. Whatever this is.` },
      { who: "deb", text: `I'm told the GM is coming over for a comment.` },
      { who: "gm", do: "enter", text: `No comment!` },
      { who: "gm", do: "run", to: 1060, text: fx.trucks ? `That truck is for equipment! Bye!` : `No questions! No refunds!` },
      { who: "gm", do: "exit" },
      ...starWalk(
        isNew ? `I signed here this week. ${fx.fire ? "Is it always on fire?" : "Why is everybody crying?"}` : `Is this the line for getting traded? To ${top.manager}?`,
        { who: "deb", text: `${star?.name}, anything for the fans?` },
        dropped.length ? `${M} dropped ${dropped[0]} for nothing. I'm leaving before he gets to me.` : `Yeah. ${M} couldn't set a lineup if the app did it for him.`,
      ),
      { who: "fan1", do: "jump", fx: boom, text: fx.fire ? `Deb, your shoes are on fire.` : `Deb, somebody spray painted FIRE ${M.toUpperCase()} on your van.` },
      { who: "deb", do: "shake", text: `WE! ARE! LIVE!` },
      { who: "deb", do: "fall", pause: 1400 },
      { who: "deb", do: "getup", text: `Where was I.` },
    ];
  }

  if (tier === "dynasty") {
    // Premise: the superstitious coach begs everyone not to say the streak out loud. Everyone says it. He goes down. Twice.
    const statue = fx.statue;
    return [
      { who: "deb", text: `...a team that has now won ${S} straight—` },
      { who: "coach", do: "run", to: 490, text: `DON'T SAY THE NUMBER!` },
      { who: "deb", text: `What number?` },
      { who: "coach", do: "shake", text: `You KNOW what number, Deb.` },
      { who: "visitor", do: "enter", fx: boom, text: `${S} IN A ROW, BABY! ${top.manager.toUpperCase()} CAN SUCK IT!` },
      { who: "coach", do: "spin", text: `Somebody get this man out of here!` },
      { who: "visitor", do: "exit", text: `YOU CAN'T FIRE ME, I'M IN A COSTUME!` },
      ...(star
        ? ([
            { who: "star", do: "enter", to: 460, text: isNew ? `I just signed. Did I hear we've won ${S} straight?` : `Coach, is it true we've won ${S} straight?` },
            { who: "coach", do: "fall", pause: 700 },
            { who: "deb", text: `The coach is down. ${star.name}, how does ${M} do it?` },
            { who: "star", do: "exit", text: `He doesn't. We win in spite of him. Have you seen his waiver claims?` },
          ] as Beat[])
        : ([{ who: "coach", do: "fall", pause: 700 }] as Beat[])),
      ...(rival ? ([{ who: "rival", do: "enter", text: `Enjoy it, ${M}. Luck runs out. Ask ${worst.manager}.` }] as Beat[]) : []),
      { who: "gm", do: "enter", text: statue ? `Deb! Have you seen my statue?` : `Where's my statue? I was PROMISED a statue!` },
      { who: "deb", text: statue ? `It's solid gold. It's also hideous.` : `They want ${8 - s} more wins first.` },
      ...(rival
        ? ([
            { who: "gm", do: "fight", with: "rival", text: `Luck THAT, asshole.` },
            { who: "rival", do: "getup" },
            { who: "rival", do: "exit", text: `I'm telling the commissioner!` },
          ] as Beat[])
        : []),
      { who: "gm", do: "cheer", fx: boom ?? "flash", text: `${S} STRAIGHT! SAY IT WITH ME!` },
      { who: "coach", do: "getup", text: `Did... did somebody say a number?` },
      { who: "fan1", do: "jump", fx: "flash", text: `${S}!!!` },
      { who: "coach", do: "fall", pause: 1200 },
      { who: "coach", do: "getup" },
      { who: "gm", do: "exit", text: `I'm going to go stare at it.` },
    ];
  }

  // Premise: the team is so mediocre Deb has to beg anyone to feel anything; the bored fan finally feels something, with his fists.
  return [
    { who: "deb", text: `Let's try another fan. Sir, how are we feeling about ${team.name}?` },
    { who: "fan1", text: `It's fine.` },
    { who: "deb", text: `Rank ${team.rank}. That's all you've got?` },
    { who: "fan1", do: "shake", text: `...Woo?` },
    { who: "deb", text: `Can I get anybody to riot? Even a little?` },
    {
      who: "visitor",
      do: "enter",
      text: s < 0 ? `I heard there was a riot!` : s > 0 ? `I heard there's a streak! Do we get fireworks?` : `I heard there was drama!`,
    },
    { who: "deb", text: s < 0 ? `It's ${L} losses. That's not riot money.` : s > 0 ? s === 1 ? `It's one win. Fireworks start at five.` : `It's ${S} wins. Fireworks start at five.` : `There isn't.` },
    { who: "visitor", do: "exit", text: `Call me when you're as bad as ${worst.manager}. That's a show.` },
    { who: "gm", do: "enter", text: `Deb! Huge news! I'm thinking about a waiver claim.` },
    { who: "deb", text: `Thinking.` },
    { who: "gm", do: "jump", text: `Thinking HARD.` },
    ...starWalk(
      isNew ? `I just signed. Am I starting? Nobody tells me anything.` : `Coach, am I starting this week?`,
      { who: "coach", text: `You've started every week, son.` },
      `Huh. Didn't feel like it. Neither does ${M}'s strategy.`,
    ),
    ...(rival
      ? ([
          { who: "rival", do: "enter", text: `I drove over to gloat. There's nothing here to gloat about.` },
          { who: "fan1", do: "fight", with: "rival", text: `Huh. That felt like something.` },
          { who: "deb", text: `Finally. Emotion.` },
          { who: "rival", do: "getup" },
          { who: "rival", do: "exit", text: `I'm gonna go gloat at ${worst.manager} instead.` },
        ] as Beat[])
      : ([{ who: "fan1", do: "jump", text: `Huh. I felt something.` }] as Beat[])),
    { who: "coach", text: `Middle of the table, Deb. It's where coaches go to die slowly.` },
    { who: "gm", do: "exit", text: `Claim's in! ...I think. How do I check?` },
  ];
}

/* ------------------------------------------------------------------ */
/* Overlays: the ribbon board, one word on the big board, and the      */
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

/** The LED ribbon on the upper-deck fascia: team, record, streak, repeated so it is in frame wherever the camera is. */
function RibbonBoard({ team, tier }: { team: Team; tier: Tier }) {
  const text = `${team.name.toUpperCase()}   ${rec(team)}   ${streakTag(team.streak)}`;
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
  return "MEH";
}

function Background(ctx: RoomCtx) {
  const { team } = ctx;
  const { tier, s } = read(ctx);
  const fx = team.effects;
  const hue = teamHue(team);
  const tarps = tier === "collapse" ? (fx.fire ? 0 : fx.trucks ? 4 : 3) : tier === "mid" ? (s < 0 ? 2 : 1) : 0;
  const word = bigWord(team, tier);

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

      {/* The big board says one word */}
      <rect x={514} y={62} width={235} height={80} fill="#020617" opacity={0.9} />
      <text
        className={tier === "collapse" ? "stadium-flicker" : undefined}
        x={631}
        y={126}
        textAnchor="middle"
        fontSize={Math.min(62, 400 / word.length)}
        fill={tier === "collapse" ? "#f87171" : tier === "dynasty" ? "#fde047" : "#94a3b8"}
        style={SIGN}
        letterSpacing={2}
      >
        {word}
      </text>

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
    if (team.effects.statue) return `${team.name} have won ${s} straight. There is a gold statue of ${team.manager}. It's hideous.`;
    if (tier === "dynasty") return `${team.name} have won ${s} straight. The coach is begging everyone not to say the number.`;
    if (team.effects.suitcases) return `${team.name} are ${rec(team)} with ${team.moves} moves this week. Suitcases are piling up at the tunnel.`;
    return `${team.name} are ${rec(team)}, rank ${team.rank}. Deb is begging the crowd to feel something.`;
  },
  npcs,
  script,
  Background,
  Foreground,
};

export default room;
