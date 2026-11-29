import { cacheLife } from "next/cache";
import playerNames from "@/data/players.json";

const LEAGUE_ID = "1389331951139172352";
const API = "https://api.sleeper.app/v1";
const NAMES = playerNames as unknown as Record<string, [string, string, string | null]>;

type SleeperUser = {
  user_id: string;
  display_name: string;
  avatar?: string | null;
  metadata?: { team_name?: string };
};
type SleeperRoster = {
  roster_id: number;
  owner_id: string | null;
  settings: { wins: number; losses: number; fpts: number; fpts_decimal?: number };
  metadata?: { streak?: string };
  players?: string[] | null;
  starters?: string[] | null;
};
type SleeperTx = {
  transaction_id: string;
  type: "free_agent" | "waiver" | "trade" | "commissioner";
  status: string;
  status_updated: number;
  roster_ids: number[];
  adds: Record<string, number> | null;
  drops: Record<string, number> | null;
};

export type Effects = {
  fire: boolean;
  trucks: boolean;
  protest: boolean;
  statue: boolean;
  fireworks: boolean;
  bunting: boolean;
  suitcases: boolean;
  newsVan: boolean;
};

export type Team = {
  rosterId: number;
  name: string;
  manager: string;
  wins: number;
  losses: number;
  points: number;
  streak: number;
  moves: number;
  approval: number;
  status: string;
  effects: Effects;
  avatar: string | null;
  rank: number;
  players: Player[];
};

export type Story = {
  id: string;
  rosterId: number;
  team: string;
  when: string;
  headline: string;
  sub: string;
  /** Sleeper transaction type: free_agent, waiver, trade or commissioner. */
  kind: string;
  /** Real names of the players this team added and dropped in this move. */
  added: string[];
  dropped: string[];
};

export type Player = {
  id: string;
  name: string;
  pos: string;
  nfl: string | null;
  starter: boolean;
  headshot: string;
};

export type Town = {
  league: string;
  week: number;
  teams: Team[];
  stories: Story[];
};

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`);
  if (!res.ok) throw new Error(`Sleeper ${path} returned ${res.status}`);
  return res.json();
}

const SUBS = [
  "Sources describe the front office as “rudderless.”",
  "A rival exec, granted anonymity to speak freely: “Bold. Wrong, but bold.”",
  "Ownership was not consulted. Ownership found out from this feed.",
  "Fans have started leaving one-star reviews of the stadium.",
  "The league office has opened an inquiry.",
  "Asked for comment, the GM said “no” and walked into a glass door.",
  "Local talk radio has been taking calls about it for six straight hours.",
  "Analysts are calling it “a move,” which is the nicest thing they could think of.",
  "A team spokesperson called it “part of the plan.” There is no plan.",
  "The locker room group chat has reportedly gone silent.",
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

const player = (id: string) => NAMES[id]?.[0] ?? "an unnamed player";

const whenFmt = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/New_York",
});

function gap(ms: number) {
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${mins} minutes`;
  const hrs = Math.round(mins / 60);
  return hrs === 1 ? "an hour" : `${hrs} hours`;
}

function statusLine(streak: number, moves: number) {
  if (streak <= -8) return "Fired. Stadium is on fire.";
  if (streak <= -4) return "Relocation talks under way.";
  if (streak <= -3) return "Fans protesting outside.";
  if (streak >= 8) return "Statue commissioned.";
  if (streak >= 5) return "Parade scheduled.";
  if (streak >= 3) return "The city is buzzing.";
  if (moves >= 4) return "Revolving door installed.";
  return "Quiet. Too quiet.";
}

export async function getTown(): Promise<Town> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });

  const [league, state, users, rosters] = await Promise.all([
    get<{ name: string }>(`/league/${LEAGUE_ID}`),
    get<{ week: number }>(`/state/nfl`),
    get<SleeperUser[]>(`/league/${LEAGUE_ID}/users`),
    get<SleeperRoster[]>(`/league/${LEAGUE_ID}/rosters`),
  ]);
  const week = Math.max(1, state.week);
  const weeks = [week - 1, week, week + 1].filter((w) => w >= 1 && w <= 18);
  const tx = (
    await Promise.all(
      weeks.map((w) => get<SleeperTx[]>(`/league/${LEAGUE_ID}/transactions/${w}`)),
    )
  )
    .flat()
    .filter((t) => t.status === "complete")
    .sort((a, b) => b.status_updated - a.status_updated);

  const userById = new Map(users.map((u) => [u.user_id, u]));
  const now = Date.now();
  const weekAgo = now - 7 * 24 * 3600 * 1000;
  const latestRoster = tx[0]?.roster_ids[0];

  const teams: Team[] = rosters.map((r) => {
    const u = r.owner_id ? userById.get(r.owner_id) : undefined;
    const manager = u?.display_name ?? `Team ${r.roster_id}`;
    const m = /^(\d+)([WL])$/.exec(r.metadata?.streak ?? "");
    const streak = m ? Number(m[1]) * (m[2] === "W" ? 1 : -1) : 0;
    const { wins, losses } = r.settings;
    const games = wins + losses;
    const moves = tx.filter(
      (t) => t.status_updated >= weekAgo && t.roster_ids.includes(r.roster_id),
    ).length;
    const approval = Math.round(
      Math.min(98, Math.max(2, 15 + (games ? wins / games : 0.5) * 70 + streak * 2.5)),
    );
    return {
      rosterId: r.roster_id,
      name: u?.metadata?.team_name?.trim() || manager,
      manager,
      wins,
      losses,
      points: r.settings.fpts + (r.settings.fpts_decimal ?? 0) / 100,
      streak,
      moves,
      approval,
      status: statusLine(streak, moves),
      avatar: u?.avatar ? `https://sleepercdn.com/avatars/thumbs/${u.avatar}` : null,
      rank: 0,
      players: (r.players ?? []).map((id) => ({
        id,
        name: NAMES[id]?.[0] ?? id,
        pos: NAMES[id]?.[1] ?? "?",
        nfl: NAMES[id]?.[2] ?? null,
        starter: (r.starters ?? []).includes(id),
        headshot: /^\d+$/.test(id)
          ? `https://sleepercdn.com/content/nfl/players/thumb/${id}.jpg`
          : `https://sleepercdn.com/images/team_logos/nfl/${id.toLowerCase()}.png`,
      })),
      effects: {
        fire: streak <= -8,
        trucks: streak <= -4,
        protest: streak <= -3,
        statue: streak >= 8,
        fireworks: streak >= 5,
        bunting: streak >= 3,
        suitcases: moves >= 4,
        newsVan: r.roster_id === latestRoster,
      },
    };
  });

  [...teams]
    .sort((a, b) => b.wins - a.wins || b.points - a.points)
    .forEach((t, i) => (t.rank = i + 1));

  const teamById = new Map(teams.map((t) => [t.rosterId, t]));
  const stories: Story[] = tx.slice(0, 60).map((t) => {
    const rosterId = t.roster_ids[0];
    const team = teamById.get(rosterId);
    const who = team?.manager ?? "A mystery GM";
    const adds = Object.keys(t.adds ?? {});
    const drops = Object.keys(t.drops ?? {});
    let headline: string;

    const signedEarlier = drops
      .map((id) =>
        tx.find(
          (o) =>
            o.status_updated < t.status_updated &&
            t.status_updated - o.status_updated < 48 * 3600 * 1000 &&
            o.adds?.[id] === rosterId,
        ),
      )
      .find(Boolean);

    if (t.type === "trade") {
      const other = teamById.get(t.roster_ids[1])?.manager ?? "an unnamed GM";
      headline = `${who} and ${other} agree to a trade nobody asked for`;
    } else if (signedEarlier && drops.length) {
      const d = gap(t.status_updated - signedEarlier.status_updated);
      headline = adds.length
        ? `${who} releases ${player(drops[0])} ${d} after signing him, pivots to ${player(adds[0])}`
        : `${who} releases ${player(drops[0])} ${d} after signing him`;
    } else if (!adds.length && drops.length) {
      headline = `${who} drops ${player(drops[0])}, signs no one`;
    } else if (t.type === "waiver" && adds.length) {
      headline = drops.length
        ? `${who} wins waiver claim on ${player(adds[0])}, cuts ${player(drops[0])} to make room`
        : `${who} wins waiver claim on ${player(adds[0])}`;
    } else if (adds.length) {
      headline = drops.length
        ? `${who} signs ${player(adds[0])}, shows ${player(drops[0])} the door`
        : `${who} signs ${player(adds[0])}`;
    } else {
      headline = `${who} files paperwork with the league office`;
    }

    return {
      id: t.transaction_id,
      rosterId,
      team: team?.name ?? who,
      when: `${whenFmt.format(t.status_updated)} ET`,
      headline,
      sub: SUBS[hash(t.transaction_id) % SUBS.length],
      kind: t.type,
      added: adds.filter((id) => t.adds?.[id] === rosterId).map(player),
      dropped: drops.filter((id) => t.drops?.[id] === rosterId).map(player),
    };
  });

  return { league: league.name, week, teams, stories };
}
