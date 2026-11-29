import type { ReactNode } from "react";
import { cast, gmLook } from "../Character";
import type { NpcSpec, RoomCtx, RoomDef, Story, Team } from "../types";

/* ---------- data helpers (pure, deterministic) ---------- */

const BEBAS = { fontFamily: "var(--font-bebas), Impact, sans-serif" };
const INK = "#0f172a";

const games = (t: Team) => t.wins + t.losses;
const pct = (t: Team) => (games(t) ? (t.wins / games(t)).toFixed(3).replace(/^0/, "") : ".000");
const ppg = (t: Team) => (games(t) ? (t.points / games(t)).toFixed(1) : "0.0");
const ord = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};
const streakTag = (s: number) => (s > 0 ? `W${s}` : s < 0 ? `L${-s}` : "—");
const streakWords = (s: number) =>
  s > 1 ? `Won the last ${s}` : s === 1 ? "Won the last one" : s < -1 ? `Lost the last ${-s}` : s === -1 ? "Lost the last one" : "No streak";
const trunc = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function wrap(text: string, max: number, maxLines: number) {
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
  if (out.length > maxLines) {
    const kept = out.slice(0, maxLines);
    kept[maxLines - 1] = trunc(kept[maxLines - 1] + " " + out[maxLines], max);
    return kept;
  }
  return out;
}

function show({ data, team }: RoomCtx) {
  const teams = data.teams;
  const N = teams.length;
  const byRank = [...teams].sort((a, b) => a.rank - b.rank);
  const leader = byRank[0];
  const second = byRank[1] ?? byRank[0];
  const byPoints = [...teams].sort((a, b) => b.points - a.points);
  const ptsRank = (t: Team) => byPoints.findIndex((x) => x.rosterId === t.rosterId) + 1;
  const disaster = [...teams].sort((a, b) => a.streak - b.streak || a.approval - b.approval || b.rank - a.rank)[0];
  const busiest = [...teams].sort((a, b) => b.moves - a.moves || a.rank - b.rank)[0];
  const hotSeat = [...teams].sort((a, b) => a.approval - b.approval || b.rank - a.rank).slice(0, 3);
  const totalMoves = teams.reduce((s, t) => s + t.moves, 0);
  const avgMoves = N ? totalMoves / N : 0;
  const gb = (t: Team) => leader.wins - t.wins;
  const lead = leader.wins - second.wins;
  const storiesOf = (t: Team) => data.stories.filter((s) => s.rosterId === t.rosterId);
  const tStories = storiesOf(team);
  const breaking: Story | undefined = tStories[0] ?? data.stories[0];
  // If the visitor follows the leader, the smug guest chair goes to whoever is in second.
  const guestTeam = team.rosterId === leader.rosterId ? second : leader;
  return { N, byRank, leader, second, ptsRank, disaster, busiest, hotSeat, avgMoves, totalMoves, gb, lead, storiesOf, tStories, breaking, guestTeam };
}

/* ---------- the episode ---------- */

type Line = { who: string; text: string };

function episode(ctx: RoomCtx): Line[] {
  const { data, team: T } = ctx;
  const S = show(ctx);
  const { N, leader: L, second, disaster: D, busiest: B } = S;
  const out: Line[] = [];
  const say = (who: string, text: string) => out.push({ who, text });
  const isD = T.rosterId === D.rosterId;
  const isL = T.rosterId === L.rosterId;
  const isB = T.rosterId === B.rosterId;

  // COLD OPEN: the league's biggest disaster
  say("producer", "We're live in five, four— oh no. Oh god. We're already live.");
  say("rick", `WELCOME TO THE LITTLE JERUSALEM REPORT, WEEK ${data.week}! I'm Rick, I'm furious, and our top story is ${D.name}.`);
  if (D.streak <= -8) say("rick", `${-D.streak} STRAIGHT LOSSES! The stadium is on fire, ${D.manager}! Literally! The fire department sent a sympathy card!`);
  else if (D.streak <= -4) say("rick", `${-D.streak} STRAIGHT LOSSES! There are moving trucks outside, ${D.manager}! The franchise is packing its own boxes!`);
  else if (D.streak < 0) say("rick", `${-D.streak} straight losses and ${D.approval} percent approval! ${D.manager}, what the FUCK is the plan?`);
  else say("rick", `Nobody's even on a losing streak, so tonight's disaster is whoever the fans hate most: ${D.manager}, at ${D.approval} percent.`);
  say("kevin", `${D.name}: ${D.wins}-${D.losses}. Winning percentage ${pct(D)}. ${ppg(D)} points per game, ${ord(S.ptsRank(D))} of ${N}. Approval: ${D.approval}.`);
  say("rick", `${ord(S.ptsRank(D))}?! Kevin, say something mean about them. I'm begging you.`);
  say("kevin", S.gb(D) > 0 ? `I don't do mean. I do numbers. They are ${plural(S.gb(D), "game")} out of first. That is the mean part.` : "I don't do mean. They're somehow tied for first in wins. That's the mean part, for everyone else.");
  say("rick", "Let's go LIVE to Deb at the stadium. DEB!");
  say("deb", "Rick, I'm not at the stadium. They cut the remote budget. I'm by the coffee machine. You can see me.");
  say("deb", `But I can confirm the official word on ${D.name} is: "${D.status}" Back to you, Rick, nine feet away.`);

  // SEGMENT: the team the visitor follows
  if (isD) say("rick", `And since YOU follow ${T.name}, we're staying on this dumpster. ${T.manager} is backstage sweating through a team polo.`);
  else say("rick", `Now, the team YOU follow: ${T.name}. ${T.manager} is backstage sweating through a team polo. Kevin, numbers.`);
  say(
    "kevin",
    `${T.wins}-${T.losses}, rank ${T.rank} of ${N}. ${pct(T)}. ${ppg(T)} a game. ${streakWords(T.streak)}. ` +
      (isL ? `Leading by ${plural(S.lead, "game")}.` : `${plural(S.gb(T), "game")} behind first.`),
  );
  if (isL) say("rick", `First place, and I STILL hate it. Nobody likes a front-runner, ${T.manager}. Nobody.`);
  else if (T.streak >= 5) say("rick", `${T.streak} straight wins? I don't trust it. I want a drug test. On the spreadsheet.`);
  else if (T.streak >= 3) say("rick", `${T.streak} in a row. Great. Now the fans think they're good. Thanks a lot, ${T.manager}.`);
  else if (T.streak <= -4) say("rick", `${-T.streak} straight losses, ${T.manager}! I've seen better management at a gas station hot dog roller!`);
  else if (T.rank > N / 2) say("rick", `${ord(T.rank)} place. ${T.manager}, you're the reason this remote has a mute button.`);
  else if (T.rank <= 4) say("rick", `Top four and I'm still bored. Do something interesting, ${T.manager}. Lose spectacularly.`);
  else say("rick", `Mediocre. Aggressively, offensively mediocre. ${T.manager}, you are the beige paint of this league.`);
  say("producer", `${T.manager}, you're on in thirty seconds. Thirty! Stop touching your face!`);
  say("gm", T.streak < 0 ? "Can I... can I not be? Can I just wave from back here?" : "I'm ready. I'm so ready. Is my mic on? Why is it on?");

  const st = S.tStories[0];
  if (st) {
    say("rick", T.moves ? `And the front office has been BUSY: ${plural(T.moves, "move")} in seven days. Kevin, read the receipt.` : "No moves this week, but the receipts are still warm. Kevin, read it.");
    say("kevin", `Latest filing, ${st.when}: ${st.headline}.`);
    const A = st.added[0];
    const X = st.dropped[0];
    if (A && X) say("rick", `${A} IN, ${X} OUT?! ${X} is finding out about it RIGHT NOW, on live television!`);
    else if (A) say("rick", `${A}?! I'm googling ${A} on air, ${T.manager}. That's how deep a cut that is.`);
    else if (X) say("rick", `They cut ${X} and signed NOBODY. That's not a roster move, that's a cry for help.`);
    else say("rick", `Paperwork. Of course it's paperwork. Nobody asked, ${T.manager}.`);
    const st2 = S.tStories[1];
    if (st2) say("kevin", `Before that: ${st2.headline}. I'm not editorializing. The list is just long.`);
  } else {
    say("kevin", `Transactions on file for ${T.name}: zero. They have not touched the roster.`);
    say("rick", T.streak > 0 ? "Zero moves and winning. Fine. Don't touch it. Don't even BREATHE on it." : `ZERO moves?! The house is on fire and ${T.manager} is upstairs taking a nap!`);
  }

  // INTERRUPTION
  say("producer", "Rick, we have to hit the sponsor read—");
  say("rick", "NOBODY CARES ABOUT THE SPONSOR, SAL! SIT DOWN!");
  say("camop", "Rick, you're on camera two. Camera two. Over here.");
  say("rick", "I'm ALWAYS on camera two, Dale! Every camera is camera two!");

  // SEGMENT: transaction watch
  if (B.moves > 0) {
    say("rick", `TRANSACTION WATCH! ${isB ? "Yes, AGAIN. " : ""}${B.manager} has hit the waiver wire like it owes them money.`);
    say(
      "kevin",
      `${plural(B.moves, "move")} in seven days. League average: ${S.avgMoves.toFixed(1)}.` +
        (S.avgMoves > 0 ? ` That's ${(B.moves / S.avgMoves).toFixed(1)} times the league.` : ""),
    );
    const bs = S.storiesOf(B)[0];
    if (bs && !isB) say("kevin", `Most recent: ${bs.headline}.`);
    say("rick", `The waiver wire is not a personality, ${B.manager}! Pick a roster and COMMIT to it!`);
  } else {
    say("rick", `TRANSACTION WATCH! Nobody made a single move in seven days. ${N} managers. Zero spines.`);
    say("kevin", "League-wide moves, last seven days: zero. I checked twice. I felt nothing both times.");
  }

  // SEGMENT: the league leader
  const leaderVoice = isL ? "gm" : "guest";
  say("rick", `And on top of the league, unfortunately: ${L.name}, ${L.wins}-${L.losses}. Here to gloat: ${L.manager}.`);
  if (L.streak >= 3) say(leaderVoice, `Thanks, Rick. ${L.streak} straight. I'd call it luck, but I don't lie on television.`);
  else if (L.streak < 0) say(leaderVoice, `Sure, I've dropped ${plural(-L.streak, "straight game")}. Still first. Let that sink in, everybody.`);
  else say(leaderVoice, "Happy to be here. Well, happy to be in first. Here is fine.");
  say(
    "kevin",
    (S.lead > 0 ? `${L.name} lead ${second.name} by ${plural(S.lead, "game")}.` : `${L.name} are tied on wins with ${second.name}; first on points.`) +
      ` ${ppg(L)} per game, ${ord(S.ptsRank(L))} in scoring.`,
  );
  if (isL) say("guest", `I'm ${second.manager}, I'm in second, and nobody invited me. I'm here anyway. Watching. Waiting.`);
  say("rick", `I hope you lose out, ${L.manager}. Professionally. And personally. Mostly professionally.`);

  // SIGN-OFF
  const nudge = isD ? "" : isL ? `${T.manager}, enjoy first while it lasts. ` : `${T.manager}, fix your team. `;
  say("rick", `That's the show! ${nudge}${D.manager}, fix EVERYTHING. I'm Rick and I hate all of you.`);
  say("kevin", isL ? `I'm Kevin. ${T.name} lead by ${plural(S.lead, "game")}. I ran the simulation. It just sighed.` : `I'm Kevin. ${T.name} are ${plural(S.gb(T), "game")} back. I ran the simulation. Don't ask.`);
  say("producer", "And we're clear! ...No. No we're not. It loops. We're live again. We are ALWAYS live.");
  return out;
}

/* ---------- the people ---------- */

function cast8(ctx: RoomCtx): NpcSpec[] {
  const { data, team: T } = ctx;
  const S = show(ctx);
  const { leader: L, disaster: D, busiest: B, guestTeam: G, N } = S;
  const st = S.tStories[0];
  const losing = T.streak < 0;

  return [
    {
      id: "janitor",
      name: "Gus",
      role: "Janitor",
      look: cast("janitor"),
      x: 185,
      scale: 0.95,
      behavior: "wander",
      range: 45,
      speed: 28,
      voice: "janitor",
      mood: "sad",
      lines: [
        `Week ${data.week}. Same coffee stain. Same screaming.`,
        `Rick kicked the desk again. Said ${D.name} made him do it.`,
        `${T.manager} sweated through the green room couch. Third one this season.`,
        "That plant's been dying since week one. Nobody waters it. It's the most honest thing in the building.",
        `I've cleaned up after ${data.teams.length} owners. ${D.manager} leaves the biggest mess. Metaphorically.`,
        "The ON AIR light never turns off. I asked. They said 'never'.",
      ],
    },
    {
      id: "gm",
      name: T.manager,
      role: "Waiting to go on",
      look: gmLook(T),
      x: 300,
      behavior: "pace",
      range: 35,
      speed: 95,
      voice: "gm",
      mood: losing ? "panic" : T.rank === 1 ? "smug" : "neutral",
      lines: [
        `I'm ${T.wins}-${T.losses}. How bad can it be? ...Don't answer that.`,
        T.rank === 1 ? "First place and they still booked me as a segment called 'Why?'" : `${ord(T.rank)} place. Kevin is going to say ${ord(T.rank)} out loud. On TV.`,
        st ? `They're definitely asking about ${st.added[0] ?? st.dropped[0] ?? "the paperwork"}. I had a plan. I think.` : "I haven't made a move. That's a strategy. Patience. Right? RIGHT?",
        losing ? `${-T.streak} straight. If Rick says "dumpster" I'm walking off.` : T.streak > 0 ? `Won ${T.streak} straight and I'm STILL nervous.` : "No streak. Just vibes. Bad ones.",
        `${T.approval} percent approval. My own fans are booing my avatar.`,
        "Is there a back door? Is that the Press Room? Oh god, that's worse.",
      ],
    },
    {
      id: "rick",
      name: "Rick",
      role: "Host",
      look: cast("rick"),
      x: 455,
      voice: "rick",
      mood: "angry",
      lines: [
        `${D.name}! ${streakTag(D.streak)}! I've screamed so much my doctor sent a cease and desist!`,
        `${T.manager}, ${T.wins}-${T.losses} is not a record, it's a confession!`,
        `${B.manager} with ${plural(B.moves, "move")} this week. Get a hobby that isn't the waiver wire!`,
        `${L.manager} in first. I'd rather eat the desk.`,
        "Don't touch me, I'm LIVE. I'm always live. I haven't been off-air since August.",
        `Week ${data.week}! Somebody bring me a stress ball and a crowbar!`,
      ],
    },
    {
      id: "producer",
      name: "Sal",
      role: "Floor producer",
      look: cast("reporter"),
      x: 610,
      scale: 0.96,
      behavior: "wander",
      range: 55,
      speed: 85,
      voice: "reporter",
      mood: "panic",
      lines: [
        `Rundown: cold open ${D.name}, then ${T.name}, then ${B.manager}, then ${L.name}. Then I cry in the car.`,
        "We have a sponsor. Rick has never once read it. It's a mattress company. They're suing.",
        `${T.manager} needs makeup. ${losing ? "A lot. For the sweat." : "Just a little. For the smugness."}`,
        "Legal wants Rick to stop saying 'fuck'. Rick read the memo on air. Twice.",
        `Ticker's got all ${N} teams. Kevin says the font is 'emotionally neutral'.`,
        "Sweat? No. This is... studio humidity. Shut up.",
      ],
    },
    {
      id: "kevin",
      name: "Kevin",
      role: "Analytics",
      look: cast("kevin"),
      x: 770,
      facing: -1,
      voice: "kevin",
      mood: "neutral",
      lines: [
        `${T.name}: ${pct(T)}. ${ppg(T)} points per game. ${ord(S.ptsRank(T))} in scoring. I feel nothing.`,
        `Gap to first for ${T.name}: ${plural(S.gb(T), "game")}.`,
        `League moves in the last seven days: ${S.totalMoves}. Average per team: ${S.avgMoves.toFixed(1)}.`,
        `${D.name} approval: ${D.approval} percent. That's a number. I report numbers.`,
        "Rick asked me to 'bring the energy'. I brought a spreadsheet.",
        "I smiled once. In 2019. The model flagged it as an outlier.",
      ],
    },
    {
      id: "deb",
      name: "Deb",
      role: "'Live from the stadium'",
      look: cast("deb"),
      x: 900,
      facing: -1,
      voice: "deb",
      mood: "neutral",
      lines: [
        "I'm 'live from the stadium'. The stadium is a poster of a stadium.",
        `The vibe around ${T.name}: "${T.status}" That's what my sources say. My source is the scoreboard.`,
        `Ask me about ${D.manager}. Go on. I have a whole face for it.`,
        "Fourteen years of journalism. Now I stand next to a fern and say 'back to you'.",
        "Rick, I can hear you. We're in the same room. Stop yelling 'can you hear me'.",
      ],
    },
    {
      id: "camop",
      name: "Dale",
      role: "Camera two",
      look: cast("coach"),
      x: 1005,
      facing: -1,
      scale: 0.97,
      behavior: "wander",
      range: 30,
      speed: 40,
      voice: "coach",
      mood: "neutral",
      lines: [
        "Camera two. The only camera. Rick calls them all camera two.",
        `I zoom in on Rick when he says ${D.manager}. Ratings go up. Rick's blood pressure goes up.`,
        "Don't stand there, you're in the shot. Actually, stay. You're the most interesting thing in it.",
        `Producer wants a tight shot on ${T.manager} sweating. Got it. In 4K.`,
        "Thirty years behind a lens. I filmed a moon landing rehearsal. Now this.",
      ],
    },
    {
      id: "guest",
      name: G.manager,
      role: G.rosterId === L.rosterId ? "Guest · 1st place" : "Guest · 2nd place",
      look: gmLook(G),
      x: 1100,
      facing: -1,
      voice: "gm",
      mood: "smug",
      lines: [
        `${G.wins}-${G.losses}. I'd sign autographs but you'd just sell them.`,
        G.rosterId === L.rosterId ? `${ord(1)} place. I just like to say it. First. First first first.` : `Second. For now. I can see first from here. It smells nice.`,
        `${T.rosterId === G.rosterId ? "" : `${T.manager}? `}Cute team. Real cute. Like a participation trophy.`,
        `${D.manager} asked me for advice. I said 'no'. That WAS the advice.`,
        `Do they have a green room, or is this ${ord(T.rank)}-place hospitality?`,
        `${ppg(G)} points a game. I don't check. Kevin told me. Twice. I made him.`,
      ],
    },
  ];
}

/* ---------- overlays on the wall of screens ---------- */

function Screen({ id, x, y, w, h, children, tint = "#0b1530" }: { id: string; x: number; y: number; w: number; h: number; children: ReactNode; tint?: string }) {
  return (
    <g>
      <clipPath id={`studio-${id}`}>
        <rect x={x} y={y} width={w} height={h} />
      </clipPath>
      <g clipPath={`url(#studio-${id})`}>
        <rect x={x} y={y} width={w} height={h} fill={tint} opacity={0.9} />
        {children}
      </g>
    </g>
  );
}

function Background(ctx: RoomCtx) {
  const { data, team: T } = ctx;
  const S = show(ctx);
  const st = S.breaking;
  const head = st ? wrap(st.headline.toUpperCase(), 28, 4) : ["NOBODY HAS MADE A MOVE.", "NOT ONE.", "THIS IS THE STORY."];
  const isL = T.rosterId === S.leader.rosterId;

  // standings: top 4, with the followed team forced onto the last row if it isn't up there
  const top = S.byRank.slice(0, 4);
  if (!top.some((t) => t.rosterId === T.rosterId)) top[3] = T;

  // ticker
  const tick =
    S.byRank.map((t) => `${t.rank}. ${t.name} ${t.wins}-${t.losses} ${streakTag(t.streak)}`).join("   •   ") +
    "   •   " +
    data.stories
      .slice(0, 3)
      .map((s) => `BREAKING: ${s.headline}`)
      .join("   •   ") +
    "   •   ";
  const tickW = Math.round(tick.length * 8.1);

  return (
    <>
      <image href="/art/studio.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />

      {/* ON AIR light on the left pillar */}
      <g>
        <rect x={181} y={148} width={62} height={30} rx={5} fill="#1e0b0b" stroke={INK} strokeWidth={3} />
        <rect className="blink" x={185} y={152} width={54} height={22} rx={3} fill="#ef4444" />
        <text x={212} y={170} textAnchor="middle" fontSize={20} fill="#fff7ed" style={BEBAS}>ON AIR</text>
      </g>

      {/* exits */}
      <g>
        <rect x={48} y={142} width={64} height={24} rx={3} fill="#052e16" stroke={INK} strokeWidth={3} />
        <text x={80} y={161} textAnchor="middle" fontSize={19} fill="#4ade80" style={BEBAS}>◀ EXIT</text>
      </g>
      <g>
        <rect x={1110} y={58} width={120} height={28} rx={3} fill="#1e293b" stroke={INK} strokeWidth={3} />
        <text x={1170} y={79} textAnchor="middle" fontSize={19} fill="#fde047" style={BEBAS}>PRESS ROOM ▶</text>
      </g>

      {/* big centre screen: BREAKING */}
      <Screen id="main" x={521} y={89} w={236} h={131}>
        <rect x={521} y={89} width={236} height={24} fill="#dc2626" />
        <text className="blink" x={529} y={108} fontSize={20} fill="#fff" style={BEBAS}>● BREAKING</text>
        <text x={749} y={108} textAnchor="end" fontSize={14} fill="#fee2e2" style={BEBAS}>WEEK {data.week}</text>
        {head.map((l, i) => (
          <text key={i} x={529} y={134 + i * 19} fontSize={18.5} fill="#fff" style={BEBAS}>{l}</text>
        ))}
        <text x={529} y={214} fontSize={13} fill="#fca5a5" style={BEBAS}>
          {st ? trunc(`${st.team} · ${st.when}`, 40) : "LJR NEWS DESK"}
        </text>
      </Screen>

      {/* left top: followed team record */}
      <Screen id="rec" x={392} y={89} w={113} h={50}>
        <text x={448} y={103} textAnchor="middle" fontSize={11} fill="#93c5fd" style={BEBAS}>{trunc(T.name.toUpperCase(), 20)}</text>
        <text x={448} y={127} textAnchor="middle" fontSize={26} fill="#fff" style={BEBAS}>{T.wins}-{T.losses}</text>
        <text x={448} y={137} textAnchor="middle" fontSize={10} fill="#fde047" style={BEBAS}>#{T.rank} · {streakTag(T.streak)}</text>
      </Screen>

      {/* left red: hot seat */}
      <Screen id="hot" x={392} y={149} w={113} h={80} tint="#450a0a">
        <text x={398} y={163} fontSize={14} fill="#fca5a5" style={BEBAS}>🔥 HOT SEAT</text>
        {S.hotSeat.map((t, i) => {
          const y = 170 + i * 20;
          const me = t.rosterId === T.rosterId;
          return (
            <g key={t.rosterId}>
              <text x={398} y={y + 8} fontSize={11.5} fill={me ? "#fde047" : "#fff"} style={BEBAS}>{trunc(t.name.toUpperCase(), 15)}</text>
              <text x={500} y={y + 8} textAnchor="end" fontSize={11.5} fill="#fca5a5" style={BEBAS}>{t.approval}%</text>
              <rect x={398} y={y + 11} width={100} height={5} fill="#1f0707" />
              <rect x={398} y={y + 11} width={Math.max(3, t.approval)} height={5} fill={t.approval < 30 ? "#ef4444" : "#f59e0b"} />
            </g>
          );
        })}
      </Screen>

      {/* far left small screens */}
      <Screen id="wk" x={308} y={118} w={70} h={51}>
        <text x={343} y={133} textAnchor="middle" fontSize={12} fill="#93c5fd" style={BEBAS}>WEEK</text>
        <text x={343} y={163} textAnchor="middle" fontSize={32} fill="#fff" style={BEBAS}>{data.week}</text>
      </Screen>
      <Screen id="mv" x={308} y={179} w={70} h={50}>
        <text x={343} y={193} textAnchor="middle" fontSize={11} fill="#93c5fd" style={BEBAS}>MOVES · 7 DAYS</text>
        <text x={343} y={223} textAnchor="middle" fontSize={30} fill={T.moves >= 4 ? "#f87171" : "#fff"} style={BEBAS}>{T.moves}</text>
      </Screen>

      {/* right red top: standings */}
      <Screen id="std" x={772} y={89} w={115} h={68} tint="#450a0a">
        <text x={778} y={102} fontSize={13} fill="#fca5a5" style={BEBAS}>STANDINGS</text>
        {top.map((t, i) => {
          const me = t.rosterId === T.rosterId;
          const y = 116 + i * 13;
          return (
            <g key={t.rosterId}>
              {me && <rect x={774} y={y - 10} width={111} height={13} fill="#fde047" opacity={0.25} />}
              <text x={778} y={y} fontSize={12} fill={me ? "#fde047" : "#fff"} style={BEBAS}>{t.rank}. {trunc(t.name.toUpperCase(), 14 - String(t.rank).length)}</text>
              <text x={882} y={y} textAnchor="end" fontSize={12} fill="#fff" style={BEBAS}>{t.wins}-{t.losses}</text>
            </g>
          );
        })}
      </Screen>

      {/* right red bottom: gap to first */}
      <Screen id="gap" x={772} y={167} w={115} h={52} tint="#450a0a">
        <text x={829} y={181} textAnchor="middle" fontSize={12} fill="#fca5a5" style={BEBAS}>{isL ? "LEAD OVER 2ND" : "GAMES BACK"}</text>
        <text x={829} y={213} textAnchor="middle" fontSize={32} fill="#fff" style={BEBAS}>{isL ? `+${S.lead}` : S.gb(T)}</text>
      </Screen>

      {/* far right: following + approval */}
      <Screen id="fol" x={903} y={86} w={80} h={53}>
        <text x={943} y={99} textAnchor="middle" fontSize={11} fill="#93c5fd" style={BEBAS}>FOLLOWING</text>
        <clipPath id="studio-ava">
          <circle cx={943} cy={118} r={15} />
        </clipPath>
        <circle cx={943} cy={118} r={15} fill="#e2e8f0" />
        {T.avatar && <image href={T.avatar} x={928} y={103} width={30} height={30} preserveAspectRatio="xMidYMid slice" clipPath="url(#studio-ava)" />}
        <circle cx={943} cy={118} r={15} fill="none" stroke="#fff" strokeWidth={2} />
      </Screen>
      <Screen id="apr" x={903} y={149} w={80} h={72}>
        <text x={943} y={164} textAnchor="middle" fontSize={12} fill="#93c5fd" style={BEBAS}>APPROVAL</text>
        <text x={943} y={197} textAnchor="middle" fontSize={32} fill={T.approval < 35 ? "#f87171" : T.approval > 65 ? "#4ade80" : "#fde047"} style={BEBAS}>{T.approval}%</text>
        <rect x={911} y={205} width={64} height={7} fill="#1e293b" />
        <rect x={911} y={205} width={(64 * T.approval) / 100} height={7} fill={T.approval < 35 ? "#ef4444" : T.approval > 65 ? "#22c55e" : "#eab308"} />
      </Screen>

      {/* ticker strip along the top of the anchor desk */}
      <g>
        <clipPath id="studio-tick">
          <rect x={372} y={228} width={534} height={24} />
        </clipPath>
        <rect x={372} y={228} width={534} height={24} fill="#0b0f1a" stroke={INK} strokeWidth={3} />
        <g clipPath="url(#studio-tick)">
          <g>
            <animateTransform attributeName="transform" type="translate" from="0 0" to={`${-tickW} 0`} dur={`${Math.round(tickW / 55)}s`} repeatCount="indefinite" />
            {[0, 1, 2].map((k) => (
              <text key={k} x={452 + k * tickW} y={246} fontSize={18} fill="#fde047" textLength={tickW - 20} lengthAdjust="spacing" style={BEBAS}>
                {tick}
              </text>
            ))}
          </g>
        </g>
        <rect x={372} y={228} width={78} height={24} fill="#dc2626" stroke={INK} strokeWidth={3} />
        <text x={411} y={247} textAnchor="middle" fontSize={18} fill="#fff" style={BEBAS}>LJR LIVE</text>
      </g>
    </>
  );
}

const room: RoomDef = {
  id: "studio",
  name: "LJR Studios",
  width: 1260,
  floorY: 475,
  spawnX: 380,
  doors: [
    { x: 80, to: "hub", label: "Main Street" },
    { x: 1195, to: "press", label: "Press Room" },
  ],
  blurb: (ctx) => {
    const S = show(ctx);
    return `ON AIR: Rick is screaming about ${S.disaster.name} (${streakTag(S.disaster.streak)}). ${ctx.team.manager} is up next and sweating.`;
  },
  npcs: cast8,
  script: episode,
  Background,
};

export default room;
