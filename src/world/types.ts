import type { ComponentType } from "react";
import type { Player, Story, Team } from "@/lib/league";

export type { Player, Story, Team };

export type RoomId =
  | "hub"
  | "studio"
  | "stadium"
  | "locker"
  | "office"
  | "bar"
  | "press"
  | "owner"
  | "practice"
  | "alley"
  | "tailgate";

/** Which voice a character speaks with. Mapped to real voices in src/world/voice.ts. */
export type VoiceKey =
  | "rick"
  | "kevin"
  | "deb"
  | "commish"
  | "owner"
  | "bartender"
  | "fan"
  | "coach"
  | "gm"
  | "player"
  | "reporter"
  | "janitor";

export type Mood = "neutral" | "happy" | "angry" | "sad" | "panic" | "smug";

/** Every illustrated character body that exists in public/art/ch. */
export type ArtKey =
  | "rick"
  | "kevin"
  | "deb"
  | "fan"
  | "bartender"
  | "commish"
  | "owner"
  | "coach"
  | "janitor"
  | "reporter"
  | "intern"
  | "granny"
  | "mascot"
  | "ref"
  | "security"
  | "agent"
  | "vendor"
  | "player"
  | "gm"
  | "gm2";

/**
 * How a character is drawn. Build these with the helpers in Character.tsx
 * (`cast`, `gmLook`, `playerLook`) instead of by hand.
 */
export type Look = {
  art: ArtKey;
  /** Photo shown as a big round bobblehead. Only for the headless bodies: player, gm, gm2. */
  face?: string | null;
  /** Recolours the outfit (degrees). Only for player, gm, gm2. */
  hue?: number;
};

/** All league data is real and comes from Sleeper. Never invent values for it. */
export type WorldData = {
  league: string;
  week: number;
  teams: Team[];
  stories: Story[];
};

export type NpcSpec = {
  /** Unique within the room. */
  id: string;
  name: string;
  role?: string;
  look: Look;
  /** Feet position in room coordinates. */
  x: number;
  scale?: number;
  mood?: Mood;
  /** idle = stands still, wander = strolls with pauses, pace = walks back and forth nonstop. */
  behavior?: "idle" | "wander" | "pace";
  /** How far from x the NPC may roam (default 140). */
  range?: number;
  /** Walking speed in units per second (default 70). */
  speed?: number;
  facing?: 1 | -1;
  /** Starts hidden. Bring them on with an `enter` beat in the script. */
  offstage?: boolean;
  /** Things this character says. Shown as speech bubbles, both randomly and when clicked. */
  lines: string[];
  /** Voice used when this character is clicked and speaks aloud. */
  voice?: VoiceKey;
  /** Clicking this character opens an interactive overlay instead of just talking. */
  action?: "showdown" | "press";
};

/**
 * One beat of a scene. A beat can be a line, a physical action, or both.
 * Movement beats (`enter`, `walk`, `run`) finish moving before the line is spoken;
 * `exit` speaks the line first and then leaves.
 */
export type Beat = {
  /** NPC id from `npcs`. */
  who: string;
  /** What they say. Keep it short: one thought, under about 110 characters. */
  text?: string;
  /**
   * enter: walk on from the nearest edge of the room to `to` (or their home x). Use with `offstage: true` NPCs.
   * exit: walk off the nearest edge and disappear.
   * walk / run: move to `to`.
   * jump, shake, spin, cheer: a 1-2 second physical reaction on the spot.
   * fall: collapse flat on the floor and stay there until a later `getup` beat.
   * fight: run at the character named in `with`; both vanish into a cartoon brawl cloud for a few
   *   seconds, then reappear with the `with` character knocked flat (as if by `fall`).
   */
  do?: "enter" | "exit" | "walk" | "run" | "jump" | "shake" | "spin" | "cheer" | "fall" | "getup" | "fight";
  /** For `fight`: the NPC id of the opponent (the one who loses). */
  with?: string;
  /** Destination x for enter / walk / run. */
  to?: number;
  /** Whole-screen effect fired as the beat starts: a camera shake or a white flash. */
  fx?: "quake" | "flash";
  /** Extra silence after this beat, in milliseconds (comic timing). */
  pause?: number;
};

export type Door = {
  /** Centre of the doorway on the floor, in room coordinates. */
  x: number;
  to: RoomId;
  label: string;
};

/** `team` is the team the visitor is currently following (changeable in the HUD). */
export type RoomCtx = { data: WorldData; team: Team };

export type RoomDef = {
  id: RoomId;
  name: string;
  /** Room width in SVG units. The viewport shows 960 x 540 of it at a time. */
  width: number;
  /** Y of the floor line characters stand on (use 470). */
  floorY: number;
  spawnX: number;
  /** Shrinks or grows every character in this room (default 1). Use about 0.8 outdoors. */
  charScale?: number;
  doors: Door[];
  /** One line for the map screen saying what is happening here right now. */
  blurb: (ctx: RoomCtx) => string;
  npcs: (ctx: RoomCtx) => NpcSpec[];
  /**
   * The room's scene: a list of beats the director plays in order, one at a time.
   * The camera moves to whoever the beat belongs to, everything else dims, and the line
   * shows as a subtitle (spoken aloud when voices are on). See `Beat`.
   */
  script?: (ctx: RoomCtx) => Beat[];
  /** SVG content drawn behind the characters. Coordinates 0..width by 0..540. */
  Background: ComponentType<RoomCtx>;
  /** Optional SVG content drawn in front of the characters (desks, bars, railings). */
  Foreground?: ComponentType<RoomCtx>;
};

/** Props every interactive overlay (src/world/games/*) receives. */
export type OverlayProps = RoomCtx & { onClose: () => void };
