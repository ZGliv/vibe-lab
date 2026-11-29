import "./character.css";
import { useEffect, useId, useSyncExternalStore } from "react";
import type { ArtKey, Look, Mood, Player, Team } from "./types";

/** Source art is 760px tall; characters stand CHAR_HEIGHT units tall in the world at scale 1. */
const SRC_H = 760;
export const CHAR_HEIGHT = 250;
const K = CHAR_HEIGHT / SRC_H;

/** Cast with a drawn face: the head's top piece hinges open when they talk. */
const FLAP: Partial<Record<ArtKey, { w: number; tx: number; tw: number; th: number }>> = {
  rick: { w: 339, tx: 82, tw: 196, th: 186 },
  kevin: { w: 187, tx: 9, tw: 178, th: 186 },
  deb: { w: 215, tx: 0, tw: 215, th: 168 },
  fan: { w: 396, tx: 103, tw: 212, th: 173 },
  bartender: { w: 337, tx: 97, tw: 178, th: 137 },
  commish: { w: 418, tx: 115, tw: 188, th: 168 },
  owner: { w: 438, tx: 0, tw: 438, th: 325 },
  coach: { w: 284, tx: 65, tw: 190, th: 151 },
  janitor: { w: 315, tx: 37, tw: 226, th: 209 },
  reporter: { w: 260, tx: 52, tw: 173, th: 167 },
  intern: { w: 223, tx: 37, tw: 186, th: 151 },
  granny: { w: 290, tx: 12, tw: 259, th: 210 },
  mascot: { w: 270, tx: 17, tw: 253, th: 173 },
  ref: { w: 203, tx: 0, tw: 203, th: 217 },
  security: { w: 328, tx: 95, tw: 122, th: 95 },
  agent: { w: 279, tx: 42, tw: 137, th: 138 },
  vendor: { w: 239, tx: 0, tw: 198, th: 215 },
};

/** Headless bodies that wear a real photo as a bobblehead. `base` is the outfit's own hue. */
const BOB: Partial<Record<ArtKey, { w: number; cx: number; cy: number; r: number; base: number }>> = {
  player: { w: 287, cx: 158, cy: 62, r: 84, base: 0 },
  gm: { w: 271, cx: 148, cy: 54, r: 80, base: 225 },
  gm2: { w: 188, cx: 105, cy: 54, r: 78, base: 0 },
};

/** A named cast member: rick, kevin, deb, fan, bartender, commish, owner, coach, janitor, reporter, intern. */
export function cast(art: ArtKey): Look {
  return { art };
}

/** Each team's colour, as a hue angle. Players' jerseys and their GM's top share it. */
export function teamHue(team: Team): number {
  return (team.rosterId * 150) % 360;
}

/** The team's manager: a schlubby body in team colours with their Sleeper avatar as the head. */
export function gmLook(team: Team): Look {
  return {
    art: team.rosterId % 2 ? "gm" : "gm2",
    face: team.avatar ? team.avatar.replace("/thumbs/", "/") : null,
    hue: teamHue(team),
  };
}

/** A real rostered player: football body in team colours with his real headshot as the head. */
export function playerLook(player: Player, team: Team): Look {
  return { art: "player", face: player.headshot, hue: teamHue(team) };
}

/** Cut-out heads from /api/head, keyed by Sleeper player id: size once loaded, null if it failed. */
const heads = new Map<string, { w: number; h: number } | null>();
const headListeners = new Set<() => void>();
/** /api/head draws every source photo pixel as this many output pixels (SCALE in the route). */
const HEAD_PX = 1.5;

const requested = new Set<string>();

function loadHead(id: string) {
  if (requested.has(id)) return;
  requested.add(id);
  const img = new Image();
  const done = (v: { w: number; h: number } | null) => {
    heads.set(id, v);
    headListeners.forEach((l) => l());
  };
  img.onload = () => done({ w: img.naturalWidth, h: img.naturalHeight });
  img.onerror = () => done(null);
  img.src = `/api/head?id=${id}`;
}

function subscribeHeads(l: () => void) {
  headListeners.add(l);
  return () => {
    headListeners.delete(l);
  };
}

/** The cut-out head for a Sleeper player headshot URL, once it has loaded (null otherwise). */
function useCutout(url: string | null | undefined) {
  const id = url?.match(/\/players\/thumb\/(\d+)\.jpg$/)?.[1] ?? null;
  useEffect(() => {
    if (id) loadHead(id);
  }, [id]);
  const size = useSyncExternalStore(
    subscribeHeads,
    () => (id ? heads.get(id) : null),
    () => null,
  );
  return id && size ? { src: `/api/head?id=${id}`, ...size } : null;
}

function Face({ url, cx, cy, r }: { url: string | null | undefined; cx: number; cy: number; r: number }) {
  const id = useId();
  const cut = useCutout(url);
  if (cut) {
    // While loading, or if the cut-out fails, the round photo below is drawn instead.
    // Bobblehead cut-out: the image's bottom centre is the bottom of the neck, which sits at the
    // bottom of the head circle. Drawn bigger than life (r/58 body units per photo pixel) for the bobblehead look.
    const k = r / 58 / HEAD_PX;
    const w = cut.w * k;
    const h = cut.h * k;
    return (
      <g className="ch-bob">
        <image href={cut.src} x={cx - w / 2} y={cy + r - h} width={w} height={h} />
      </g>
    );
  }
  const headshot = !!url && url.includes("/players/");
  // Sleeper headshots are 350x254 with the face centred near (175,105) and about 175px tall.
  const s = (2 * r) / 178;
  return (
    <g className="ch-bob">
      <clipPath id={id}>
        <circle cx={cx} cy={cy} r={r} />
      </clipPath>
      <circle cx={cx} cy={cy} r={r} fill={headshot ? "#e5e7eb" : "#f8fafc"} />
      {url ? (
        headshot ? (
          <image href={url} x={cx - 175 * s} y={cy - 108 * s} width={350 * s} height={254 * s} clipPath={`url(#${id})`} />
        ) : (
          <image href={url} x={cx - r} y={cy - r} width={2 * r} height={2 * r} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id})`} />
        )
      ) : (
        <text x={cx} y={cy + 22} textAnchor="middle" fontSize={64} fontWeight={800} fill="#64748b">?</text>
      )}
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#0f172a" strokeWidth={6} />
    </g>
  );
}

/**
 * A full-body illustrated character, CHAR_HEIGHT units tall, facing right, feet at (0,0).
 * Animation is pure CSS driven by ancestor attributes: data-walk="1" and data-talk="1".
 */
export function Character({ look, mood = "neutral" }: { look: Look; mood?: Mood }) {
  const flap = FLAP[look.art];
  const bob = BOB[look.art];
  const w = (flap ?? bob)!.w;
  const src = `/art/ch/${look.art}`;
  const hue = bob && look.hue !== undefined ? look.hue - bob.base : 0;
  // Stagger idle animation so a crowd does not move in sync.
  const delay = `-${((look.face?.length ?? 0) * 0.37 + look.art.length * 0.61) % 3.4}s`;

  return (
    <g className={`ch ch-${mood}`}>
      <ellipse cx={0} cy={2} rx={w * K * 0.42} ry={9} fill="#000" opacity={0.28} />
      <g className="ch-bounce">
        <g className="ch-mood">
          <g className="ch-sway" style={{ animationDelay: delay }}>
            <g transform={`translate(${(-w * K) / 2} ${-CHAR_HEIGHT}) scale(${K})`}>
              <image href={`${src}.png`} width={w} height={SRC_H} />
              {bob && hue !== 0 && (
                <image href={`${src}-tint.png`} width={w} height={SRC_H} style={{ filter: `hue-rotate(${hue}deg)` }} />
              )}
              {flap && (
                <>
                  <image href={`${src}-dark.png`} x={flap.tx} y={0} width={flap.tw} height={flap.th} />
                  <image className="ch-top" href={`${src}-top.png`} x={flap.tx} y={0} width={flap.tw} height={flap.th} />
                </>
              )}
              {bob && <Face url={look.face} cx={bob.cx} cy={bob.cy} r={bob.r} />}
            </g>
          </g>
        </g>
      </g>
    </g>
  );
}
