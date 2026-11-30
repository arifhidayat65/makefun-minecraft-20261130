// HIGHWATER — shared numbers. One place for the world size, the tide schedule,
// the block palette and the win conditions.

export const WORLD = { sx: 64, sy: 48, sz: 64 };

// The sea's floor and ceiling. The band between them is what the tide eats.
export const SEA = { low: 12, high: 19 };

// One full tide: low slack, rise, high slack, fall = 72 seconds.
export const TIDE = { period: 72, low: 12, rise: 24, high: 12, fall: 24 };

export const SUNSHARDS = 12;
export const BEACON_HEIGHT = 6; // placed blocks stacked above the tide line
export const DISSOLVE_SECONDS = 4.5; // soaked this long, a block gives way
export const ERODE_TICK = 0.2;
export const ERODE_BUDGET = 56; // blocks per tick

// Block ids are their index here. 0 is air.
export const BLOCKS = [
  { name: 'air', top: 0x000000, side: 0x000000, bottom: 0x000000 },
  { name: 'turf', top: 0x74c95c, side: 0x7a5836, bottom: 0x7a5836 },
  { name: 'loam', top: 0x7d5b39, side: 0x6d4e30, bottom: 0x664a2d },
  { name: 'granite', top: 0x939aa6, side: 0x828a96, bottom: 0x717986 },
  { name: 'silt', top: 0xead9a2, side: 0xdfcb92, bottom: 0xd3bd84 },
  { name: 'driftwood', top: 0xc29257, side: 0x8b6238, bottom: 0xa87b47 },
  { name: 'canopy', top: 0x53a24d, side: 0x418c42, bottom: 0x357a3b },
  { name: 'crystal', top: 0xa8f6ff, side: 0x74e2f6, bottom: 0x51bfd9 },
];

export const SELECTABLE = [1, 2, 3, 4, 5, 6, 7];

export const PLAYER = {
  radius: 0.3,
  height: 1.78,
  eye: 1.62,
  walk: 4.6,
  sprint: 7.4,
  swim: 3.2,
  jump: 8.6,
  gravity: 27,
  reach: 6,
};

export const COLORS = {
  sky: 0x14304a,
  fog: 0x16344c,
  water: 0x13506e,
  shard: 0x9ff8ff,
};
