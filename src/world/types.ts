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
  | "practice";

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
  /** Things this character says. Shown as speech bubbles, both randomly and when clicked. */
  lines: string[];
  /** Voice used when this character is clicked and speaks aloud. */
  voice?: VoiceKey;
  /** Clicking this character opens an interactive overlay instead of just talking. */
  action?: "showdown" | "press";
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
   * Optional scripted conversation that plays by itself on a loop, one line at a time,
   * in order (spoken aloud when the visitor has voices on). `who` is an NPC id from `npcs`.
   * Use it for scenes that should feel like a live show or an argument in progress.
   */
  script?: (ctx: RoomCtx) => { who: string; text: string }[];
  /** SVG content drawn behind the characters. Coordinates 0..width by 0..540. */
  Background: ComponentType<RoomCtx>;
  /** Optional SVG content drawn in front of the characters (desks, bars, railings). */
  Foreground?: ComponentType<RoomCtx>;
};

/** Props every interactive overlay (src/world/games/*) receives. */
export type OverlayProps = RoomCtx & { onClose: () => void };
