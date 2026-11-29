import { gmLook } from "../Character";
import type { RoomDef } from "../types";

const room: RoomDef = {
  id: "tailgate",
  name: "The Lot",
  width: 1260,
  floorY: 470,
  spawnX: 400,
  doors: [{ x: 120, to: "hub", label: "Main Street" }, { x: 1140, to: "stadium", label: "The Stadium" }],
  blurb: ({ team }) => `${team.name} are ${team.wins}-${team.losses}.`,
  npcs: ({ team }) => [
    { id: "gm", name: team.manager, look: gmLook(team), x: 700, voice: "gm", lines: [`We are ${team.wins}-${team.losses}.`] },
  ],
  Background: () => <image href="/art/tailgate.jpg" x={0} y={0} width={1260} height={540} preserveAspectRatio="none" />,
};

export default room;
