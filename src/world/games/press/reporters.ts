import type { ArtKey } from "../../types";

/** The press corps. All fictional. */
export type Reporter = {
  name: string;
  outlet: string;
  /** One-line vibe, shown under the name when they ask. */
  bit: string;
  /** Which illustrated cast body plays them. */
  art: ArtKey;
  /** Size tweak so two reporters sharing a body still read as different people. */
  scale: number;
  badge: string;
};

export const REPORTERS: Reporter[] = [
  {
    name: "Dale Pruitt",
    outlet: "The Waiver Wire Gazette",
    bit: "34 years on the beat. Has never once been impressed.",
    art: "reporter",
    scale: 1,
    badge: "#f59e0b",
  },
  {
    name: "Brenda Vasquez-Holt",
    outlet: "Little Jerusalem Ledger",
    bit: "Brings a spreadsheet to every presser. Uses it as a weapon.",
    art: "deb",
    scale: 1.04,
    badge: "#38bdf8",
  },
  {
    name: "Chip Malone",
    outlet: "WFFL 1440 AM “The Blowhard”",
    bit: "Four-hour drive-time show. Paid by the decibel.",
    art: "rick",
    scale: 1,
    badge: "#ef4444",
  },
  {
    name: "Gus Whitaker",
    outlet: "Sleeper Cell Podcast",
    bit: "Records everything. Monetizes your pain by Thursday.",
    art: "intern",
    scale: 1,
    badge: "#a3e635",
  },
  {
    name: "Marjorie Klump",
    outlet: "Fantasy Monthly (Print Edition)",
    bit: "Still faxes her stories in. Disappointed in all of you.",
    art: "deb",
    scale: 0.93,
    badge: "#c084fc",
  },
  {
    name: "Rex Okafor",
    outlet: "The Bench Report",
    bit: "Asks one question. It's always the one you were dreading.",
    art: "kevin",
    scale: 0.98,
    badge: "#f472b6",
  },
];
