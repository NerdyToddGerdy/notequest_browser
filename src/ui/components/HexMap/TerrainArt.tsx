import type { ReactNode } from "react";
import type { LocationKind, Terrain } from "../../../data/hexTables.ts";
import { hexKey, type HexCoord } from "../../../engine/hexState.ts";

/**
 * The little drawings that make a hex read as a place: peaks, pines, reeds, waves. Pen marks on a
 * paper map, in one or two tones over the terrain's own fill, and purely decorative -- the hex's
 * label and aria-label still say what it is.
 */

/** Stable pseudo-random numbers for a hex, so its trees never move between renders. */
function hexHash(coord: HexCoord, salt: number): number {
  let h = Math.imul(coord.q * 374761 + coord.r * 668265 + salt * 1274126, 1103515245);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Around the hex but clear of its middle, where the name goes. */
const SLOTS: readonly (readonly [number, number])[] = [
  [-19, -13],
  [0, -23],
  [19, -14],
  [-20, 15],
  [1, 25],
  [20, 16],
];

const line = (d: string, color: string, width = 1.3): ReactNode => (
  <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" />
);

const waves = (color: string): ReactNode => line("M-8 0q2.7-4 5.3 0t5.3 0 5.3 0", color);

const MOTIF: Record<Terrain, ReactNode> = {
  plain: line("M-4 3q0-4-2-6M0 3V-5M4 3q0-4 2-6", "#8d7440"),
  mountain: (
    <>
      <path d="M-10 7L0-10 10 7Z" fill="#8b7a60" />
      <path d="M0-10L10 7H2L3 0Z" fill="#4c402f" />
      <path d="M-3.5-4L0-10 3.5-4 1-2.5-1-4.5Z" fill="#e9ddc2" />
    </>
  ),
  forest: (
    <>
      <path d="M0-10L6 0H3L7 6H-7L-3 0H-6Z" fill="#4e7147" />
      <path d="M0-10L6 0H3L7 6H0Z" fill="#213620" />
      {line("M0 6V9", "#1a2817", 1.8)}
    </>
  ),
  swamp: (
    <>
      {line("M-4 4V-5M0 4V-8M4 4V-4", "#9aa86b")}
      {line("M-8 6H-2M1 6H8", "#7d9a94")}
    </>
  ),
  desert: line("M-10 4Q-4-5 1 3Q5-2 10 4", "#9c7431"),
  water: waves("#7fa6b8"),
  glacier: (
    <>
      <path d="M-7 6L-3-7 1 6Z" fill="#f2fbfd" />
      <path d="M0 6L4-3 8 6Z" fill="#8fc3d2" />
    </>
  ),
  tundra: (
    <>
      {line("M-7 3H-2M2 0H7", "#dfe8ea", 1.6)}
      {line("M0 5V0M-2 2L0 0 2 2", "#5f747c", 1)}
    </>
  ),
  magma: line("M-9 2L-4-3 0 2 4-2 9 3M0 2L1 7", "#ffb052", 1.6),
  seaOfBlood: waves("#b4565b"),
  forestOfImpaled: line("M-4 6V-7M4 6V-5M-7-3H-1M1-1H7", "#a58793", 1.5),
  plainOfThorns: line("M-8 4Q0-8 8 4M-4-1L-7-5M0-3V-8M4-1L7-5", "#b196a1"),
  milkShakeSea: waves("#b5628f"),
  lollipopForest: (
    <>
      {line("M0 0V8", "#f6e4ee", 1.6)}
      <circle cy="-3" r="5" fill="#f0b6d3" />
      <circle cy="-3" r="2" fill="#8d3d6b" />
    </>
  ),
  marshmallowMountain: <path d="M-9 6Q-9-2-4-2-3-9 2-7 7-6 6-1 10 0 9 6Z" fill="#c9b3a6" />,
  caramelPlain: line("M-8 1Q-4-4 0 1T8 1M-5 6Q-2 3 1 6", "#7d4e1f"),
};

export function TerrainArt({
  terrain,
  coord,
  x,
  y,
  hasLabel,
}: {
  terrain: Terrain;
  coord: HexCoord;
  x: number;
  y: number;
  hasLabel: boolean;
}) {
  // A named place gets less scenery, so the name and its badges stay easy to read.
  const wanted = hasLabel ? 2 : 4;
  const slots = SLOTS.map((slot, i) => ({ slot, order: hexHash(coord, i) }))
    .sort((a, b) => a.order - b.order)
    .slice(0, wanted)
    // Back to front, so nearer trees overlap the ones behind.
    .sort((a, b) => a.slot[1] - b.slot[1]);
  return (
    <g aria-hidden="true" pointerEvents="none">
      {slots.map(({ slot: [dx, dy] }, i) => {
        const jx = (hexHash(coord, i + 20) - 0.5) * 5;
        const jy = (hexHash(coord, i + 40) - 0.5) * 4;
        const size = 0.82 + hexHash(coord, i + 60) * 0.3;
        return (
          <g
            key={`${hexKey(coord)}-${i}`}
            transform={`translate(${x + dx + jx} ${y + dy + jy}) scale(${size})`}
          >
            {MOTIF[terrain]}
          </g>
        );
      })}
    </g>
  );
}

const INK = "#2a2016";
const WALL = "#e9ddc2";

/** A small building over a named place: rooftops for a city, a keep for a fortress, broken columns
 * for ruins. Everything else is named by its label alone. */
export function LocationArt({ kind, x, y }: { kind: LocationKind; x: number; y: number }) {
  let art: ReactNode = null;
  if (/city/i.test(kind)) {
    art = (
      <>
        <path d="M-11 5V-2L-7-6-3-2V5ZM3 5V-1L7-5 11-1V5Z" fill={WALL} />
        <path d="M-4 5V-6L0-11 4-6V5Z" fill={WALL} />
        <path d="M-5-6L0-12 5-6Z" fill="#a63c1d" />
      </>
    );
  } else if (/fortress/i.test(kind)) {
    art = (
      <path d="M-9 5V-9H-5V-6H-2V-9H2V-6H5V-9H9V5H3V0Q0-3-3 0V5Z" fill={WALL} fillRule="evenodd" />
    );
  } else if (kind === "ruins") {
    art = <path d="M-9 5V-7L-5-5V5ZM-2 5V-2L2-4V5ZM5 5V-9H9V5Z" fill={WALL} />;
  }
  if (!art) return null;
  return (
    <g
      aria-hidden="true"
      pointerEvents="none"
      transform={`translate(${x} ${y})`}
      stroke={INK}
      strokeWidth="1.1"
      strokeLinejoin="round"
    >
      {art}
    </g>
  );
}
