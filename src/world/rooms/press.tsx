import { gmLook } from "../Character";
import type { RoomDef } from "../types";

const room: RoomDef = {
  id: "press",
  name: "Press Room",
  width: 1260,
  floorY: 470,
  spawnX: 400,
  doors: [
    { x: 110, to: "hub", label: "Main Street" },
  ],
  blurb: ({ team }) => `${team.name} are ${team.wins}-${team.losses}.`,
  npcs: ({ team }) => [
    {
      id: "gm",
      name: team.manager,
      role: "GM",
      look: gmLook(team),
      x: 700,
      behavior: "wander",
      voice: "gm",
      mood: team.streak <= -3 ? "sad" : team.streak >= 3 ? "happy" : "neutral",
      lines: [`We are ${team.wins}-${team.losses}.`],
    },
  ],
  Background: () => (
    <>
      <image href="/art/press.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />
    </>
  ),
};

export default room;
