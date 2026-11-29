import type { Player, Story, Team, WorldData } from "../../types";

export type Kind = "corporate" | "blame" | "meltdown" | "honest";
export type Crowd = "gasp" | "laugh" | "groan" | "silence" | "boo" | "clap";

export type Answer = {
  kind: Kind;
  /** What the GM says at the podium. */
  quote: string;
  /** Change to owner approval. */
  delta: number;
  crowd: Crowd;
  /** Follow-up jab from another reporter. */
  jab: string;
  headline: string;
};

export type Question = {
  id: string;
  reporter: number;
  jabBy: number;
  text: string;
  answers: Answer[];
};

export const KIND_LABEL: Record<Kind, string> = {
  corporate: "Non-answer",
  blame: "Blame someone",
  meltdown: "Lose it",
  honest: "Tell the truth",
};

export const CROWD_LINE: Record<Crowd, string> = {
  gasp: "*Collective gasp*",
  laugh: "*The room erupts*",
  groan: "*Audible groans*",
  silence: "*Dead silence. A chair creaks.*",
  boo: "*Boos from the back row*",
  clap: "*Someone slow-claps*",
};

/* ---------- small helpers ---------- */

export function rngFrom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const pick = <T,>(arr: T[], rng: () => number): T => arr[Math.floor(rng() * arr.length)];

export function ord(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
}

export const fmtPts = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
const rec = (t: Team) => `${t.wins}-${t.losses}`;
const s = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const A = (
  kind: Kind,
  quote: string,
  delta: number,
  crowd: Crowd,
  jab: string,
  headline: string,
): Answer => ({ kind, quote, delta, crowd, jab, headline });

/* ---------- context built from real league data ---------- */

type Ctx = {
  t: Team;
  M: string;
  n: number;
  week: number;
  rng: () => number;
  others: Team[];
  leader: Team;
  second: Team;
  rival: Team;
  above: Team;
  ptsRank: (x: Team) => number;
  mostPts: Team;
  hottest: Team;
  coldest: Team;
  stories: Story[];
  star: string;
  star2: string;
  star3: string;
  bench: string | null;
};

function makeCtx(data: WorldData, t: Team, rng: () => number): Ctx {
  const all = data.teams;
  const others = all.filter((x) => x.rosterId !== t.rosterId);
  const byRank = [...all].sort((a, b) => a.rank - b.rank);
  const byPts = [...all].sort((a, b) => b.points - a.points);
  const ptsRank = (x: Team) => byPts.findIndex((y) => y.rosterId === x.rosterId) + 1;
  const otherByRank = byRank.filter((x) => x.rosterId !== t.rosterId);
  const leader = byRank[0].rosterId === t.rosterId ? otherByRank[0] : byRank[0];
  const second = otherByRank[0];
  const above = byRank[t.rank - 2] ?? otherByRank[0];
  const neighbours = otherByRank.filter((x) => Math.abs(x.rank - t.rank) <= 2);
  const rival = neighbours.length ? pick(neighbours, rng) : otherByRank[0];
  const hottest = [...others].sort((a, b) => b.streak - a.streak)[0];
  const coldest = [...others].sort((a, b) => a.streak - b.streak)[0];

  const named = (p: Player) => p.name && !/^\d+$/.test(p.name);
  const starters = shuffle(t.players.filter((p) => p.starter && named(p)), rng);
  const benchers = shuffle(t.players.filter((p) => !p.starter && named(p)), rng);
  const pool = starters.length ? starters : benchers;
  const nameAt = (i: number, fallback: string) => pool[i]?.name ?? fallback;

  return {
    t,
    M: t.manager,
    n: all.length,
    week: data.week,
    rng,
    others,
    leader,
    second,
    rival,
    above,
    ptsRank,
    mostPts: byPts[0].rosterId === t.rosterId ? byPts[1] : byPts[0],
    hottest,
    coldest,
    stories: data.stories.filter((x) => x.rosterId === t.rosterId),
    star: nameAt(0, "my RB1"),
    star2: nameAt(1, "my WR2"),
    star3: nameAt(2, "my flex"),
    bench: benchers[0]?.name ?? null,
  };
}

/* ---------- the question bank ---------- */

type Draft = { text: string; answers: Answer[] };
type Template = {
  id: string;
  group: "form" | "rank" | "moves" | "roster" | "points" | "compare" | "approval";
  weight?: number;
  when: (c: Ctx) => boolean;
  make: (c: Ctx) => Draft;
};

const TEMPLATES: Template[] = [
  /* ===== FORM ===== */
  {
    id: "skid-long",
    group: "form",
    when: (c) => c.t.streak <= -3,
    make: (c) => {
      const L = -c.t.streak;
      return {
        text:
          L >= 8
            ? pick(
                [
                  `${c.M}, that's ${L} straight losses. ${L}! Scientists are using your season to measure how long one man can be wrong in a row. Is there a plan, or are you going for the record?`,
                  `${L} consecutive losses, ${c.M}. The last time you won, people still believed in this season. What exactly is the plan now?`,
                ],
                c.rng,
              )
            : pick(
                [
                  `${L} losses in a row, ${c.M}. At what point does this stop being a slump and start being your whole personality? Is there even a plan?`,
                  `Coach, you've dropped ${L} straight and the fans have started booing the parking lot. Is there a plan, or just a Sleeper login and vibes?`,
                ],
                c.rng,
              ),
        answers: [
          A("corporate", "We're trusting the process. The process is long. The process is, frankly, ongoing.", -3, "groan",
            `The process is losing, ${c.M}. You've perfected the process.`,
            `${c.M}: "The process is ongoing" as skid hits ${L}`),
          A("blame", `Ask ${c.star}. I put that man in my lineup every single week like an idiot and this is how I get paid back.`, -6, "gasp",
            `${c.star} didn't start himself, genius. You did. ${L} weeks running.`,
            `${c.M} throws ${c.star} under the bus as losing streak reaches ${L}`),
          A("meltdown", "You want a plan? Here's the plan: I lose again Sunday, you write about it Monday, and we all fucking die eventually. Next question.", -12, "gasp",
            "Can we get that printed on the season ticket brochure?",
            `${c.M} unravels, announces "we all die eventually" after loss No. ${L}`),
          A("honest", `I've lost ${L} in a row because I'm bad at this. I set my lineup like I'm defusing a bomb in oven mitts.`, 7, "silence",
            "...Did he just tell the truth? Somebody check if he's okay.",
            `${c.M} finally admits the obvious: "I'm bad at this"`),
        ],
      };
    },
  },
  {
    id: "skid-short",
    group: "form",
    when: (c) => c.t.streak === -1 || c.t.streak === -2,
    make: (c) => ({
      text:
        c.t.streak === -2
          ? `Two straight losses and you're ${rec(c.t)}. Is this the start of a collapse, ${c.M}, or are you just stretching before the collapse?`
          : `You lost again this week. You're ${rec(c.t)}. Is this a bump in the road, ${c.M}, or are you the bump?`,
      answers: [
        A("corporate", "Every week's a new week. We'll go back, look at the film, and get back to work.", -2, "groan",
          "There is no film. It's fantasy football. The film is you refreshing an app.",
          `${c.M} vows to "look at the film" of a fantasy football game`),
        A("blame", `${c.rival.manager} has been working against me since the draft. I'm not saying how. I'm saying look into it.`, -4, "laugh",
          `Look into what? That ${c.rival.manager} sets a lineup? Groundbreaking stuff.`,
          `${c.M} accuses ${c.rival.manager} of vague, unspecified crimes`),
        A("meltdown", "A bump? I'm a fucking crater. Write it down. C-R-A-T-E-R. Put it on the front page.", -9, "gasp",
          "He's not wrong. We've seen the satellite photos.",
          `${c.M} self-identifies as "a fucking crater"`),
        A("honest", "Honestly I panicked on Sunday morning and started the wrong guys. That one's on me.", 5, "silence",
          "Accountability? In this league? Disgusting. I love it.",
          `${c.M} takes the blame himself, press room stunned`),
      ],
    }),
  },
  {
    id: "heater",
    group: "form",
    when: (c) => c.t.streak >= 3,
    make: (c) => {
      const W = c.t.streak;
      const victim = c.coldest;
      return {
        text:
          W >= 6
            ? `${W} in a row, ${c.M}. People are talking about a statue. Have you considered that you're mostly lucky and the statue should be of a coin?`
            : `${W} straight wins, ${c.M}. Be honest: did you get better, or did everybody you played just get worse?`,
        answers: [
          A("corporate", "We just take it one week at a time and we respect every opponent.", -2, "groan",
            "You've respected them straight into the dirt. Say something real for once.",
            `${c.M} wins ${W} straight, says absolutely nothing about it`),
          A("blame", `Credit where it's due: I studied ${victim.manager}'s whole season and simply did the opposite.`, 3, "laugh",
            `${victim.manager} is going to see this clip and log off for a week.`,
            `${c.M} credits hot streak to doing the opposite of ${victim.manager}`),
          A("meltdown", "Lucky? I'm not lucky, I'm fucking inevitable. Engrave the trophy now and save the guy a trip.", -3, "boo",
            "Saving this clip for the first round of the playoffs.",
            `"I'm fucking inevitable": ${c.M} tempts fate at ${rec(c.t)}`),
          A("honest", "It's mostly luck. I'm clicking the same buttons as everyone else. Mine just started working.", 5, "silence",
            "Humility from a guy on a heater. Somebody check the water in this building.",
            `${c.M} on ${W}-game streak: "It's mostly luck"`),
        ],
      };
    },
  },
  {
    id: "small-win",
    group: "form",
    when: (c) => c.t.streak === 1 || c.t.streak === 2,
    make: (c) => ({
      text: `You won ${c.t.streak === 1 ? "this week" : "two straight"} and you're ${rec(c.t)}. Should anyone believe in this, or is it the fake-out right before the face-plant?`,
      answers: [
        A("corporate", "We're building momentum and the guys are locked in.", -2, "groan",
          `Locked in to what, ${c.M}? You're ${ord(c.t.rank)}.`,
          `${c.M} declares "momentum" after ${c.t.streak === 1 ? "one win" : "two wins"}`),
        A("blame", `Fake-out? Tell that to ${c.rival.manager}, who's ${c.rival.rank < c.t.rank ? "sitting right above me" : "right below me"} and should be very fucking nervous.`, -1, "laugh",
          `${c.rival.manager} has never been nervous about you, ${c.M}. Not once.`,
          `${c.M} issues warning to ${c.rival.manager} nobody asked for`),
        A("meltdown", "I win a game and you STILL come at me? I could fix the waiver wire and you'd ask why I didn't do it sooner!", -6, "gasp",
          "Why didn't you do it sooner, though?",
          `${c.M} demands applause for winning a fantasy football game`),
        A("honest", "Honestly? Probably a fake-out. I have no idea what I did differently.", 4, "laugh",
          "That's the most believable thing he's said all year.",
          `${c.M} on recent win: "No idea what I did differently"`),
      ],
    }),
  },

  /* ===== RANK ===== */
  {
    id: "basement",
    group: "rank",
    weight: 3,
    when: (c) => c.t.rank >= c.n - 1,
    make: (c) => {
      const last = c.t.rank === c.n;
      return {
        text: last
          ? `You are dead last, ${c.M}. ${ord(c.n)} out of ${c.n}. Even ${c.above.manager}, who is ${rec(c.above)}, gets to look down at you. How's the view?`
          : `${ord(c.t.rank)} out of ${c.n}, ${c.M}. There is exactly one team below you. One. What exactly is the plan for climbing out of the sewer?`,
        answers: [
          A("corporate", "There's a lot of football left and we like where our guys are mentally.", -3, "laugh",
            `"Mentally." He said mentally. The standings say ${ord(c.t.rank)}, physically.`,
            `${ord(c.t.rank)}-place ${c.M} "likes where his guys are mentally"`),
          A("blame", `The schedule's rigged. ${c.leader.manager} gets to play the bums every week. I AM the bums and I still get the hard schedule.`, -5, "laugh",
            "Did he just call himself the bums? On the record?",
            `${c.M} blames schedule, accidentally admits "I am the bums"`),
          A("meltdown", "Last place is a state of mind and my mind is fucking COOKED. Is this the content you wanted? Are you all happy now?", -12, "gasp",
            "Yes. Very happy. Thank you.",
            `"My mind is cooked": ${c.M} snaps at ${ord(c.t.rank)}-place presser`),
          A("honest", "I drafted badly, I managed badly, and I will absolutely do it all again next year.", 6, "silence",
            "That's not a plan, that's a confession. Still, respect.",
            `${c.M} vows to keep being bad, earns grudging respect`),
        ],
      };
    },
  },
  {
    id: "penthouse",
    group: "rank",
    weight: 3,
    when: (c) => c.t.rank <= 2,
    make: (c) => {
      const first = c.t.rank === 1;
      return {
        text: first
          ? `You're in first at ${rec(c.t)}, ${c.M}. Everyone in this room is just waiting for you to choke. When does it happen?`
          : `You're second, right behind ${c.leader.manager}. Second place is the first loser. How does it feel to be the first loser?`,
        answers: [
          A("corporate", "We're not looking at the standings. We're focused on this week.", -1, "laugh",
            `You're ${ord(c.t.rank)}. Look at the standings a little. They're nice for you.`,
            `${ord(c.t.rank)}-place ${c.M} claims he's "not looking at the standings"`),
          first
            ? A("blame", `I won't choke. ${c.second.manager} has been waiting all year for me to slip and he can keep waiting with his ${rec(c.second)} ass.`, 3, "laugh",
                `Somewhere ${c.second.manager}'s phone just buzzed. He felt that.`,
                `${c.M} tells ${c.second.manager} to keep waiting "with his ${rec(c.second)} ass"`)
            : A("blame", `First loser? ${c.leader.manager} is one bad Sunday from being me, and I'll be right there laughing my ass off.`, 2, "laugh",
                `${c.leader.manager} would like to remind you he's still ahead of you.`,
                `${c.M} openly rooting for ${c.leader.manager}'s "one bad Sunday"`),
          A("meltdown", "CHOKE? Me? I'll choke when you pry this season out of my cold, dead app.", -4, "gasp",
            "That's what everybody says right before they choke.",
            `${c.M} vows season must be pried "from my cold, dead app"`),
          A("honest", "Probably in the playoffs, honestly. That's how this league works. It finds you.", 4, "silence",
            "Bleak. Accurate. Next.",
            `Even ${c.M} expects the playoff choke`),
        ],
      };
    },
  },
  {
    id: "furniture",
    group: "rank",
    when: (c) => c.t.rank > 2 && c.t.rank < c.n - 1 && c.t.wins - c.t.losses <= 2,
    make: (c) => ({
      text: `${rec(c.t)}, ${ord(c.t.rank)} place. You're not good enough to fear and not bad enough to feel sorry for. How does it feel to be furniture, ${c.M}?`,
      answers: [
        A("corporate", "We're right in the mix. Everything is still in front of us.", -2, "groan",
          `What's in front of you is ${c.above.manager}, and he's not moving.`,
          `${c.M} insists ${ord(c.t.rank)} place is "right in the mix"`),
        A("blame", `I'd be higher if ${c.above.manager} didn't keep lucking into points. I'd trade my whole bench to watch him lose once.`, -3, "laugh",
          `${c.above.manager} would decline that trade. We asked.`,
          `${c.M} offers entire bench for a single ${c.above.manager} loss`),
        A("meltdown", "Furniture? FURNITURE? I'm a load-bearing wall in this league, you beige motherfucker.", -9, "gasp",
          "The wall is cracked, buddy. You're the drywall.",
          `${c.M}: "I'm a load-bearing wall in this league"`),
        A("honest", "Furniture is generous. I'm the human equivalent of a bye week.", 5, "laugh",
          "Finally, a GM who knows his role.",
          `${c.M} calls himself "the human equivalent of a bye week"`),
      ],
    }),
  },

  {
    id: "bridesmaid",
    group: "rank",
    when: (c) => c.t.rank > 2 && c.t.wins - c.t.losses > 2,
    make: (c) => ({
      text: `${rec(c.t)} and you're still only ${ord(c.t.rank)}, ${c.M}. Great record, wrong zip code. ${c.leader.manager} is up top at ${rec(c.leader)}. Are you a contender or just a really good loser?`,
      answers: [
        A("corporate", "We like our position. We just need to keep stacking wins.", -2, "groan",
          `You've stacked ${c.t.wins} of them and you're still looking up at ${c.leader.manager}.`,
          `${ord(c.t.rank)}-place ${c.M} "likes our position," which is ${ord(c.t.rank)}`),
        A("blame", `I'd be first if ${c.leader.manager} had to play my schedule. Put an asterisk on his whole fucking season.`, -2, "laugh",
          `${c.leader.manager} would like the asterisk to be shaped like a trophy.`,
          `${c.M} demands asterisk on ${c.leader.manager}'s season`),
        A("meltdown", `A GOOD LOSER? I am ${rec(c.t)}! In any other league I'm a god! This league is a fucking prison!`, -7, "gasp",
          "Every league is a prison if you're not first, champ.",
          `${rec(c.t)} ${c.M} calls the league "a fucking prison"`),
        A("honest", "A really good loser. The best loser. If there were a trophy for this I'd have it already.", 5, "laugh",
          "There's no trophy for that. There's just next year.",
          `${c.M} accepts title of "the best loser"`),
      ],
    }),
  },

  /* ===== MOVES ===== */
  {
    id: "turnstile",
    group: "moves",
    weight: 3,
    when: (c) => c.t.moves >= 3 || c.stories.length >= 3,
    make: (c) => {
      const count = c.t.moves >= 3 ? `${c.t.moves} roster moves in the last week` : `${c.stories.length} roster moves in the last couple of weeks`;
      return {
        text: `You've made ${count}. Your roster has a revolving door AND a fucking turnstile. Is anybody on this team safe, ${c.M}?`,
        answers: [
          A("corporate", "We're always looking to improve the roster at every position.", -3, "groan",
            `Improve? The wire says "${c.stories[0]?.headline ?? "another move"}". That's not improving, that's panic with paperwork.`,
            `${c.M} insists ${count} are "improving the roster"`),
          A("blame", "The waiver wire made me do it. It kept showing me guys. What was I supposed to do, NOT click?", -4, "laugh",
            "The wire showed everyone guys. Only you clicked all of them.",
            `${c.M} blames waiver wire for "showing him guys"`),
          A("meltdown", `Nobody's safe! Not ${c.star}, not ${c.star2}, not you, not me! I'll drop myself if I have to!`, -10, "gasp",
            "Can he do that? Can he drop himself? Somebody call the league office.",
            `${c.M} threatens to drop himself`),
          A("honest", "I have a problem. I refresh the waiver wire like it owes me money.", 5, "laugh",
            "First step is admitting it. Second step is deleting the app.",
            `${c.M} admits waiver wire addiction in tearful presser`),
        ],
      };
    },
  },
  {
    id: "wire-story",
    group: "moves",
    weight: 4,
    when: (c) => c.stories.length > 0,
    make: (c) => {
      const story = pick(c.stories.slice(0, 4), c.rng);
      const h = story.headline;
      if (/after signing him/.test(h)) {
        return {
          text: `This just in: "${h}." Did you scout him, ${c.M}, or did you just like the sound of his name for a few hours?`,
          answers: [
            A("corporate", "We saw an opportunity, then we saw a better opportunity. That's called being nimble.", -3, "laugh",
              "It's called not knowing what the fuck you're doing.",
              `${c.M} calls roster whiplash "being nimble"`),
            A("blame", "My gut told me to sign him. Then my gut told me to cut him. If you have questions, interview my gut.", -4, "laugh",
              "His gut is 0-for-2 this week and it's still starting.",
              `${c.M} asks press to "interview my gut"`),
            A("meltdown", "I'll sign him again tomorrow and cut him the day after! It's MY roster! It's a free country with a free agent pool!", -9, "gasp",
              "The free agent pool would like a restraining order.",
              `${c.M} vows to sign and cut the same players "forever"`),
            A("honest", "I panicked. Twice. Back to back. In the same week.", 5, "silence",
              "That's two panics. That's a panic streak.",
              `${c.M} confesses to back-to-back panics`),
          ],
        };
      }
      if (/signs no one/.test(h)) {
        const dropped = /drops (.+?), signs no one/.exec(h)?.[1] ?? "a guy";
        return {
          text: `Wire report: "${h}." You cut ${dropped} and replaced him with nothing. With air. Walk us through the air, ${c.M}.`,
          answers: [
            A("corporate", "That roster spot gives us a lot of flexibility going forward.", -2, "groan",
              "Flexibility. He dropped a human being for a hole.",
              `${c.M} calls empty roster spot "flexibility"`),
            A("blame", `I'd sign someone, but ${c.mostPts.manager} has every good player in this league. Investigate HIM.`, -4, "laugh",
              `${c.mostPts.manager} has good players because he signs players. Like a lunatic.`,
              `${c.M} demands investigation into ${c.mostPts.manager} "having all the good players"`),
            A("meltdown", "The air is undefeated! The air has never fumbled! The air is my best fucking player!", -8, "laugh",
              "To be fair, the air has never been benched.",
              `${c.M} names "the air" his best player`),
            A("honest", "I forgot to pick someone up. I genuinely forgot.", 4, "laugh",
              "He forgot. The man runs a franchise and he forgot.",
              `${c.M} on empty roster spot: "I genuinely forgot"`),
          ],
        };
      }
      if (/trade/.test(h)) {
        return {
          text: `"${h}." Be honest with the people, ${c.M}: who got fleeced?`,
          answers: [
            A("corporate", "Both sides got value. It's a win-win.", -2, "groan",
              `"Win-win" is what the guy who lost the trade always says.`,
              `${c.M} calls trade "win-win," which means he lost it`),
            A("blame", "If it goes bad, it's because the other guy lied to me with his whole chest.", -4, "laugh",
              "You accepted the trade. Your chest was involved too.",
              `${c.M} pre-blames trade partner for lying "with his whole chest"`),
            A("meltdown", "I got FLEECED, okay?! Are you happy?! I knew it the second I hit accept!", -10, "gasp",
              "We are, actually, very happy.",
              `"I got fleeced": ${c.M} breaks down over trade`),
            A("honest", "I just wanted to feel something.", 4, "laugh",
              "Bro traded for an emotion.",
              `${c.M} on trade: "I just wanted to feel something"`),
          ],
        };
      }
      return {
        text: `Hot off the wire: "${h}." Ownership wants to know whose idea that was, ${c.M}.`,
        answers: [
          A("corporate", "It was a collaborative decision across our entire front office.", -3, "groan",
            `The front office is one guy and his phone, ${c.M}.`,
            `${c.M} credits move to "entire front office" (him)`),
          A("blame", `That move was a direct response to ${c.rival.manager}. He knows why. I know why. And now you all know nothing.`, -3, "laugh",
            `${c.rival.manager} has no idea why. We called him.`,
            `${c.M} says roster move was "a direct response to ${c.rival.manager}"`),
          A("meltdown", "Mine! MY idea! I'm the idea guy! Every idea on this team is mine, and that is the fucking problem!", -9, "gasp",
            "He's right. That is the problem.",
            `${c.M} declares himself "the idea guy," identifies the problem`),
          A("honest", "My idea. And in hindsight, a dogshit one.", 5, "laugh",
            "Hindsight came early this year.",
            `${c.M} reviews his own move: "dogshit"`),
        ],
      };
    },
  },
  {
    id: "ghost",
    group: "moves",
    weight: 3,
    when: (c) => c.t.moves === 0 && c.stories.length === 0,
    make: (c) => ({
      text: `You haven't made a single roster move in weeks, ${c.M}. Not one. Are you managing this team or just haunting it?`,
      answers: [
        A("corporate", "We believe in this group. Continuity matters.", -3, "groan",
          "Continuity is what they call it when you forget your password.",
          `${c.M} calls total inactivity "continuity"`),
        A("blame", `The waiver wire is garbage. ${c.mostPts.manager} took all the good guys. What's left is just names and regret.`, -3, "laugh",
          `${c.mostPts.manager} took them because he opened the app, ${c.M}.`,
          `${c.M}: waiver wire is "names and regret"`),
        A("meltdown", "I am at PEACE. I am the only calm man in this league. Do NOT make me open that fucking app.", -6, "laugh",
          "That's not peace. That's a hostage situation with yourself.",
          `${c.M} refuses to open the app, claims "peace"`),
        A("honest", "I forgot the app was on my phone.", 4, "laugh",
          "Unbelievable. Refreshing. Unbelievable.",
          `${c.M}: "I forgot the app was on my phone"`),
      ],
    }),
  },

  /* ===== ROSTER ===== */
  {
    id: "bench",
    group: "roster",
    when: (c) => c.bench !== null,
    make: (c) => {
      const b = c.bench!;
      return {
        text: `${b} is sitting on your bench right now, ${c.M}. Is he in timeout? Did he do something? Should we be worried for him?`,
        answers: [
          A("corporate", `${b} is a valued part of our depth and we love what he brings to this group.`, -2, "groan",
            `"Depth." That's what he calls guys he's too scared to start.`,
            `${c.M} calls benched ${b} "a valued part of our depth"`),
          A("blame", `I'd start ${b}, but ${c.star} is in his spot and I'm too scared to change anything.`, -3, "laugh",
            "He's scared of his own lineup. On a phone. In his hand.",
            `${c.M} admits he's "too scared" to touch his lineup`),
          A("meltdown", `Because I don't trust ANYONE. Not ${b}, not ${c.star}, not you, not the fucking app!`, -8, "gasp",
            "The app didn't do anything to you, man.",
            `${c.M} declares trust in "no one," including the app`),
          A("honest", "Because if I start him and he goes off, I have to admit I was wrong about him for weeks.", 5, "silence",
            "That's the realest thing anyone's said at this podium.",
            `${c.M} finally explains why ${b} rides the pine`),
        ],
      };
    },
  },
  {
    id: "lineup",
    group: "roster",
    when: (c) => c.t.players.filter((p) => p.starter).length >= 3,
    make: (c) => ({
      text: `Your starting lineup this week features ${c.star}, ${c.star2}, and ${c.star3}. Is that a lineup, ${c.M}, or a hostage situation?`,
      answers: [
        A("corporate", "We're comfortable with the guys we're putting out there.", -2, "groan",
          "Comfortable is how you describe a couch, not a lineup.",
          `${c.M} "comfortable" with lineup, nobody else is`),
        A("blame", `If ${c.star} doesn't show up for me this week, I'm benching him out of pure spite and starting whoever's on the wire.`, -3, "laugh",
          "Spite benching. Bold strategy. Historically terrible.",
          `${c.M} threatens ${c.star} with "spite bench"`),
        A("meltdown", `HOSTAGES? They're not the hostages! I'M the hostage! ${c.star2} has been holding me hostage since the draft!`, -8, "gasp",
          `${c.star2} has never heard of you, ${c.M}.`,
          `${c.M}: "I am the hostage"`),
        A("honest", "It's both. It's a lineup that is also a hostage situation.", 4, "laugh",
          "Honest. Horrifying. Honest.",
          `${c.M} confirms lineup is "also a hostage situation"`),
      ],
    }),
  },

  /* ===== POINTS ===== */
  {
    id: "fraud",
    group: "points",
    weight: 3,
    when: (c) => c.ptsRank(c.t) - c.t.rank >= 3,
    make: (c) => {
      const pr = c.ptsRank(c.t);
      const victim = [...c.others].sort((a, b) => (b.rank - c.ptsRank(b)) - (a.rank - c.ptsRank(a)))[0];
      return {
        text: `You're ${ord(c.t.rank)} in the standings but ${ord(pr)} in points scored. You're winning with a lineup that scores like a parking ticket. Do you feel like a fraud, ${c.M}?`,
        answers: [
          A("corporate", "A win is a win. We don't apologize for winning.", -1, "groan",
            "Nobody asked for an apology. We asked if you're a fraud.",
            `${c.M} refuses to apologize for winning ugly`),
          A("blame", `Not my fault ${victim.manager} can't win with all those points. Score them on the right days, buddy.`, 2, "laugh",
            `${victim.manager} is ${ord(c.ptsRank(victim))} in points and ${ord(victim.rank)} in the standings. That's just cruel.`,
            `${c.M} tells ${victim.manager} to "score on the right days"`),
          A("meltdown", "Fraud? I'm a fucking MAGICIAN. Points are a social construct. Wins are forever.", -3, "laugh",
            "Magicians at least know how the trick works.",
            `${c.M}: "Points are a social construct"`),
          A("honest", `Yes. Every single day. I wake up and I feel like a fraud. And I'm ${rec(c.t)}.`, 5, "laugh",
            "Imposter syndrome, except he's actually the imposter.",
            `${c.M} confirms: "I feel like a fraud"`),
        ],
      };
    },
  },
  {
    id: "cursed",
    group: "points",
    weight: 3,
    when: (c) => c.t.rank - c.ptsRank(c.t) >= 3,
    make: (c) => {
      const pr = c.ptsRank(c.t);
      const lucky = [...c.others].sort((a, b) => (c.ptsRank(b) - b.rank) - (c.ptsRank(a) - a.rank))[0];
      return {
        text: `You're ${ord(pr)} in points but ${ord(c.t.rank)} in the standings. You score and you lose anyway. Does it eat you alive that the universe hates you specifically, ${c.M}?`,
        answers: [
          A("corporate", "We control what we can control, and we're putting up a lot of points.", -2, "groan",
            `And yet you're ${ord(c.t.rank)}, ${c.M}. And yet.`,
            `${c.M} "controls what he can control," which is not winning`),
          A("blame", `${lucky.manager} is ${ord(lucky.rank)} with the ${ord(c.ptsRank(lucky))}-most points. Somebody explain to me how that's legal.`, 1, "laugh",
            `It's legal, ${c.M}. It's just funny.`,
            `${c.M} demands to know how ${lucky.manager}'s record is "legal"`),
          A("meltdown", `YES. It eats me alive. I put up ${fmtPts(c.t.points)} points and I get NOTHING. I want to sue the concept of Sunday.`, -6, "gasp",
            "Sunday has excellent lawyers.",
            `${c.M} announces plans to "sue the concept of Sunday"`),
          A("honest", "Being good and losing is worse than being bad. At least bad people have an excuse.", 4, "silence",
            "Oof. That one landed in the back row.",
            `${c.M}: "Being good and losing is worse than being bad"`),
        ],
      };
    },
  },
  {
    id: "dry",
    group: "points",
    weight: 3,
    when: (c) => c.ptsRank(c.t) === c.n,
    make: (c) => ({
      text: `You have the fewest points in the league: ${fmtPts(c.t.points)}. ${c.mostPts.manager} has ${fmtPts(c.mostPts.points - c.t.points)} more than you. Have you considered... scoring, ${c.M}?`,
      answers: [
        A("corporate", "Points aren't everything.", -3, "laugh",
          `In fantasy football, points are literally the only thing, ${c.M}.`,
          `Last-in-points ${c.M}: "Points aren't everything"`),
        A("blame", `${c.star} and ${c.star2} have been in my lineup. Draw your own conclusions.`, -4, "gasp",
          "We drew them. The conclusion is you put them there.",
          `${c.M} points at ${c.star} and ${c.star2}: "Draw your own conclusions"`),
        A("meltdown", "I score exactly as many points as I fucking WANT to, which is apparently none!", -8, "laugh",
          "Mission accomplished, then.",
          `${c.M}: "I score as many points as I want to"`),
        A("honest", "I have tried scoring. It did not go well.", 4, "laugh",
          "Least surprising update of the season.",
          `${c.M} reports scoring "did not go well"`),
      ],
    }),
  },
  {
    id: "flamethrower",
    group: "points",
    weight: 2,
    when: (c) => c.ptsRank(c.t) === 1,
    make: (c) => ({
      text: `You lead the league with ${fmtPts(c.t.points)} points, ${fmtPts(c.t.points - c.mostPts.points)} clear of ${c.mostPts.manager}. Who do you thank, and please do not say "the guys."`,
      answers: [
        A("corporate", "Honestly, I gotta thank the guys.", -2, "groan",
          "He said the guys. We literally asked him not to say the guys.",
          `${c.M} thanks "the guys" despite direct request not to`),
        A("blame", `I thank me. ${c.star} just happened to be standing where I put him.`, 1, "laugh",
          `${c.star} has never been told where to stand by ${c.M}.`,
          `${c.M} takes full credit for every point ${c.star} scored`),
        A("meltdown", "I thank NOBODY. I did this alone. In the dark. Refreshing the app at 3 AM like a goddamn raccoon.", -2, "laugh",
          "The raccoon is leading the league. Let that sink in.",
          `Points leader ${c.M} compares himself to "a goddamn raccoon"`),
        A("honest", `${c.star}. Honestly, mostly ${c.star}.`, 4, "clap",
          "A GM giving credit to a player. What is happening.",
          `${c.M} gives the credit to ${c.star}`),
      ],
    }),
  },

  /* ===== COMPARE ===== */
  {
    id: "chasing",
    group: "compare",
    when: (c) => c.t.rank > 2 && c.leader.wins > c.t.wins,
    make: (c) => {
      const d = c.leader.wins - c.t.wins;
      return {
        text: `${c.leader.manager} is ${s(d, "win")} ahead of you at ${rec(c.leader)}. What does he know that you don't, ${c.M}?`,
        answers: [
          A("corporate", `${c.leader.manager} is a great manager and we respect what he's built over there.`, -3, "groan",
            `Respect it all you want. He's still ${s(d, "win")} up on you.`,
            `${c.M} "respects" ${c.leader.manager} from ${s(d, "win")} back`),
          A("blame", "He knows how to get lucky. That's it. That's the whole secret. I've studied it.", -2, "laugh",
            "If you studied it, why aren't you lucky?",
            `${c.M} reduces ${c.leader.manager}'s season to "luck"`),
          A("meltdown", `He knows NOTHING. He's a fraud wrapped in a fraud, and the inside fraud is also ${c.leader.manager}.`, -7, "gasp",
            `${c.leader.manager}, who is ${rec(c.leader)}, could not be reached. He was busy winning.`,
            `${c.M} calls ${c.leader.manager} "a fraud wrapped in a fraud"`),
          A("honest", "Everything. He knows literally everything I don't. I should be taking notes.", 5, "silence",
            "Somebody get this man a notebook.",
            `${c.M} concedes ${c.leader.manager} "knows everything I don't"`),
        ],
      };
    },
  },
  {
    id: "vulture",
    group: "compare",
    when: (c) => c.coldest.streak <= -3,
    make: (c) => {
      const L = -c.coldest.streak;
      return {
        text: `${c.coldest.manager} has lost ${L} straight. As a peer, ${c.M}, do you send condolences or a lowball trade offer?`,
        answers: [
          A("corporate", "I hope he turns it around. Genuinely.", -2, "laugh",
            `Nobody in the history of this league has said "genuinely" and meant it.`,
            `${c.M} "genuinely" hopes ${c.coldest.manager} turns it around`),
          A("blame", `Lowball. I'm sending him ${c.bench ?? "my worst bench guy"} for his best player and a handwritten apology for his season.`, 2, "laugh",
            `${c.coldest.manager} is ${L} losses deep. He might take it.`,
            `${c.M} circles ${c.coldest.manager} with lowball offer`),
          A("meltdown", `Condolences? Fuck condolences. I hope it's ${L + 1} by Monday.`, -3, "gasp",
            "Cold. Ice cold. Respect it, though.",
            `${c.M} on ${c.coldest.manager}: "I hope it's ${L + 1} by Monday"`),
          A("honest", "Neither. I'm just relieved it's him and not me.", 3, "laugh",
            "That's the whole league's position, honestly.",
            `${c.M} "relieved" ${c.coldest.manager}'s skid isn't his`),
        ],
      };
    },
  },
  {
    id: "envy",
    group: "compare",
    when: (c) => c.hottest.streak >= 3 && c.hottest.streak > c.t.streak,
    make: (c) => ({
      text: `${c.hottest.manager} has won ${c.hottest.streak} straight. Is he better than you, ${c.M}, or is he just... better than you?`,
      answers: [
        A("corporate", "It's a long season. Streaks end.", -2, "groan",
          c.t.streak < 0 ? "Yours sure didn't." : `Bold words from ${ord(c.t.rank)} place.`,
          `${c.M} warns ${c.hottest.manager} that "streaks end"`),
        A("blame", "He's riding his luck, and the second it runs out I'll be in the parking lot, laughing.", -1, "laugh",
          "You'll be in the parking lot either way, man.",
          `${c.M} plans parking-lot laugh at ${c.hottest.manager}'s expense`),
        A("meltdown", "He's not better than me! He's just WINNING more than me! There's a difference and I'll explain it when I figure it out!", -6, "laugh",
          "We'll wait. We have time. Apparently more than you.",
          `${c.M} insists ${c.hottest.manager} is "just winning more"`),
        A("honest", "He's better than me. Write it down. Most painful sentence I've ever said.", 5, "silence",
          "Somebody frame that quote.",
          `${c.M} concedes: ${c.hottest.manager} "is better than me"`),
      ],
    }),
  },

  /* ===== APPROVAL ===== */
  {
    id: "cold-seat",
    group: "approval",
    weight: 2,
    when: (c) => c.t.approval < 40,
    make: (c) => ({
      text: `Ownership's approval of you is at ${c.t.approval}%. The owner was seen in the lobby googling "can you fire a fantasy GM mid-season." Do you still have a job, ${c.M}?`,
      answers: [
        A("corporate", "I have a great relationship with ownership. We talk every day.", -4, "laugh",
          "He blocked your number, buddy. We have sources.",
          `${c.M} claims "great relationship" with ownership at ${c.t.approval}%`),
        A("blame", `${c.t.approval}% is ${c.leader.manager}'s fault. He's been in the owner's ear all season.`, -4, "laugh",
          `${c.leader.manager} doesn't need to be in anybody's ear. Your record is doing the talking.`,
          `${c.M} blames ${c.leader.manager} for ${c.t.approval}% approval`),
        A("meltdown", "Fire me then! DO IT! I'll be in my office packing my one box of shame!", -10, "gasp",
          "One box? Optimistic.",
          `${c.M} dares ownership: "Fire me then!"`),
        A("honest", `Honestly, ${c.t.approval}% feels high.`, 6, "laugh",
          "That's the first number he's gotten right all season.",
          `${c.M} says ${c.t.approval}% approval "feels high"`),
      ],
    }),
  },
  {
    id: "warm-seat",
    group: "approval",
    weight: 2,
    when: (c) => c.t.approval >= 75,
    make: (c) => ({
      text: `Ownership has you at ${c.t.approval}% approval, ${c.M}. How, specifically, are you planning to piss that away?`,
      answers: [
        A("corporate", "We'll just keep doing what we're doing.", -1, "groan",
          "Which is what? Nobody knows. Including him.",
          `${c.M} vows to keep doing "what we're doing," whatever that is`),
        A("blame", `If I piss it away, it'll be because ${c.rival.manager} got in my head. I play down to my competition.`, -2, "laugh",
          `${c.rival.manager} has never been in anyone's head. There's no room.`,
          `${c.M} pre-blames ${c.rival.manager} for future collapse`),
        A("meltdown", "Piss it away? Watch me do it RIGHT NOW. Hey, ownership: your stadium nachos are mid.", -6, "gasp",
          "He went after the nachos. There's no coming back from the nachos.",
          `${c.M} insults stadium nachos on live air`),
        A("honest", `Probably a panic trade around Week ${c.week + 1}. It's in my nature.`, 3, "laugh",
          "Week circled. Popcorn ordered.",
          `${c.M} predicts his own Week ${c.week + 1} panic trade`),
      ],
    }),
  },
];

function closer(c: Ctx): Draft {
  const good = c.t.rank <= Math.ceil(c.n / 3);
  return {
    text: pick(
      [
        `Last question. Ownership is standing in the back with a clipboard. Should they fire you tonight, ${c.M}? Yes or no.`,
        `Final question, ${c.M}. Yes or no: should ownership walk you out of this building tonight?`,
      ],
      c.rng,
    ),
    answers: [
      A("corporate", "That's ownership's call and I fully support the process.", -3, "groan",
        "He supports the process of firing himself. Incredible.",
        `${c.M} "fully supports" process of his own firing`),
      A("blame", `If anybody gets fired it should be ${c.star}. Start with him and work your way down the depth chart.`, -6, "gasp",
        "You can't fire a fantasy player, dumbass. You can only bench him. Which you didn't.",
        `${c.M} nominates ${c.star} to be fired in his place`),
      A("meltdown", "Fire me? I QUIT. No. Wait. I don't quit. I take it back. Don't print that. STOP WRITING. WHY ARE YOU ALL STILL WRITING?", -12, "gasp",
        "We're still writing. We'll be writing for days.",
        `${c.M} quits, un-quits within four seconds`),
      good
        ? A("honest", `No. I'm ${rec(c.t)} and ${ord(c.t.rank)}. Ownership can kiss my entire ass.`, 6, "clap",
            "Somebody in the back just started chanting his name. It's ownership.",
            `${ord(c.t.rank)}-place ${c.M} to ownership: "Kiss my entire ass"`)
        : A("honest", "Yes. Honestly, yes. I'd fire me. I've seen my lineup.", 8, "silence",
            "The first honest man to stand at this podium. Fire him anyway.",
            `${c.M} on whether he should be fired: "Yes. I'd fire me."`),
    ],
  };
}

/* ---------- build a 5-question presser ---------- */

export function buildPresser(data: WorldData, team: Team, seed: number): Question[] {
  const rng = rngFrom(seed);
  const c = makeCtx(data, team, rng);
  const eligible = TEMPLATES.filter((t) => t.when(c));

  const opener = eligible.find((t) => t.group === "form") ?? eligible.find((t) => t.group === "rank");
  const chosen: Template[] = opener ? [opener] : [];
  const usedGroups = new Set(chosen.map((t) => t.group));

  const pickWeighted = (pool: Template[]) => {
    const total = pool.reduce((sum, t) => sum + (t.weight ?? 1), 0);
    let r = rng() * total;
    for (const t of pool) {
      r -= t.weight ?? 1;
      if (r <= 0) return t;
    }
    return pool[pool.length - 1];
  };

  while (chosen.length < 4) {
    const fresh = eligible.filter((t) => !chosen.includes(t) && !usedGroups.has(t.group));
    const pool = fresh.length ? fresh : eligible.filter((t) => !chosen.includes(t));
    if (!pool.length) break;
    const t = pickWeighted(pool);
    chosen.push(t);
    usedGroups.add(t.group);
  }

  // Opener stays first; shuffle the middle for variety.
  const ordered = [chosen[0], ...shuffle(chosen.slice(1), rng)].filter(Boolean);
  const drafts: { id: string; d: Draft }[] = ordered.map((t) => ({ id: t.id, d: t.make(c) }));
  drafts.push({ id: "closer", d: closer(c) });

  const reporters = shuffle([0, 1, 2, 3, 4, 5], rng);
  let honestShown = 0;
  return drafts.map(({ id, d }, i) => {
    const reporter = reporters[i % reporters.length];
    const jabBy = (reporter + 1 + Math.floor(rng() * 5)) % 6;
    // The honest answer is rare: roughly 2 of 5 questions offer it.
    const keepHonest = rng() < (id === "closer" ? 0.6 : 0.4) || (i === drafts.length - 1 && honestShown === 0);
    const answers = d.answers.filter((a) => a.kind !== "honest" || keepHonest);
    if (answers.some((a) => a.kind === "honest")) honestShown++;
    return { id, reporter, jabBy, text: d.text, answers: shuffle(answers, rng) };
  });
}

export type Verdict = { label: string; line: string; tone: "kept" | "hot" | "fired" };

export function verdictFor(approval: number, manager: string): Verdict {
  if (approval >= 60)
    return { label: "Kept the job", line: `Ownership releases a statement: ${manager} "remains our guy." For now.`, tone: "kept" };
  if (approval >= 35)
    return { label: "On the hot seat", line: `Ownership "will evaluate everything." The seat under ${manager} is now visibly smoking.`, tone: "hot" };
  return { label: "Fired on the spot", line: `Security walked ${manager} out mid-sentence. His parking spot was repainted before he reached it.`, tone: "fired" };
}
