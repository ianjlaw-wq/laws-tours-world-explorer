// World layout for the Machu Picchu prototype.
//
// Units are metres. +X = east, +Z = north, +Y = up. The main plaza is at y = 0.
// IMPORTANT: this is an artistic, compressed approximation of the real site's
// arrangement (ridge saddle between Machu Picchu Mountain to the south and
// Huayna Picchu to the north, agricultural terraces to the south, urban sector
// to the north, Sun Gate up on the south-east ridge). Distances and heights are
// scaled down for gameplay and are NOT survey accurate.

export interface Vec3 { x: number; y: number; z: number }

/** Inca Trail waypoints from just behind the Sun Gate down to the guardhouse terrace. */
export const TRAIL: Vec3[] = [
  { x: 168, y: 77, z: -256 },
  { x: 150, y: 74, z: -239 }, // Inti Punku (Sun Gate)
  { x: 128, y: 66, z: -216 },
  { x: 102, y: 58, z: -194 },
  { x: 74, y: 49, z: -170 },
  { x: 49, y: 40, z: -148 },
  { x: 26, y: 32, z: -129 },
  { x: 10, y: 27, z: -117 },
  { x: 0, y: 25, z: -112 },
];
export const TRAIL_HALF_WIDTH = 1.8;

export const SUN_GATE = { x: 150, z: -239, y: 74 };
/**
 * Player start: just behind the Sun Gate, looking down towards the city. Slightly left of the
 * trail's centre line so that Killa, waiting beyond the gate, is not hidden behind the explorer.
 */
export const PLAYER_START = { x: 159.57, z: -249.42, y: 76 };

// ---- Site levels ----
export const PLAZA_Y = 0;
export const WEST_Y = 4; // Hanan (upper / sacred) sector
export const EAST_Y = -2; // Hurin (lower / residential) sector

// Agricultural terraces climbing south from the plaza to the guardhouse.
export const AG = {
  count: 10,
  zStart: -44, // north (front) edge of first terrace
  depth: 6.2,
  rise: 2.5,
  x0: -34,
  x1: 30,
  stairX: -2,
};
export const FLANK = { rows: 5, width: 4 };

export const AG_TOP_Y =AG.rise * AG.count; // 25
export const AG_Z_END = AG.zStart - AG.depth * AG.count; // -106

export const GUARDHOUSE = { x: -12, z: -115, y: AG_TOP_Y };

// ---- Milestone C adventure (fictional puzzle interior, clearly labelled in game) ----
/** Sealed chamber built into the first agricultural terrace (fictional). */
export const CHAMBER = { x0: 10.5, x1: 17.5, zFront: AG.zStart, zBack: AG.zStart - 6.2, door: { x: 14, w: 1.3, h: 1.95 } };
/** Stone mechanism on the plaza in front of the chamber door. */
export const MECHANISM = { x: 14, z: -38.6 };
/** Where the transformation is triggered: the overlook on the trail below the Sun Gate. */
export const OVERLOOK = { x: 102, z: -194 };
export const VILLAGER_HOME = { x: 5, z: -116, y: AG_TOP_Y };

// ---- Milestone E puzzles (fictional mechanisms at real landmarks; labelled Story in game) ----
/** Temple of the Three Windows: east wall at x = WIN.wx, three windows centred at WIN.zs. */
export const WIN = { wx: -23.6, z0: 26, z1: 38, zs: [29, 32, 35], w: 1.3, sill: 1.8, top: 3.35, stand: { x: -27.2, z: 32 } };
/** Intihuatana: centre of the carved stone; top platform height. */
export const INTI = { x: -32, z: 62, top: 4 + 2.5 * 3 };
/** Temple of the Condor: head stone, niche wall (east face at x = niche.x) and the hidden chamber. */
export const CONDOR = {
  x: 34, z: -20,
  niche: { x: 26.0, zs: [-20.5, -18, -15.5], stand: { x: 27.8, z: -18 } },
  // stairwell descends northwards from the head stone into the chamber
  well: { x: 34, w: 1.5, zTop: -17.1, zBottom: -12.6 },
  room: { x0: 30, x1: 37.5, z0: -13.6, z1: -5.6, floor: -6.2, ceil: -2.6 },
};

export interface Pad {
  x0: number; x1: number; z0: number; z1: number;
  /** target height inside the rectangle */
  h: (x: number, z: number) => number;
  blend: number;
}

const flat = (y: number) => () => y;

/** Terrain flattening pads, applied in order (later pads win). */
export const PADS: Pad[] = [
  // Main plaza and the urban core
  { x0: -20, x1: 20, z0: -44, z1: 68, h: flat(PLAZA_Y), blend: 8 },
  // West (upper) sector
  { x0: -50, x1: -21, z0: -40, z1: 74, h: flat(WEST_Y), blend: 2 },
  // East (lower) sector
  { x0: 22, x1: 50, z0: -40, z1: 60, h: flat(EAST_Y), blend: 2 },
  // Flank terraces (east and west), stepping down the ridge sides.
  // Terrain sits well below the stepped terrace boxes that are built on top.
  { x0: 50.5, x1: 50 + FLANK.rows * FLANK.width, z0: -38, z1: 58, h: (x) => EAST_Y - (AG.rise * (x - 50)) / FLANK.width - 2.9, blend: 3 },
  { x0: -50 - FLANK.rows * FLANK.width, x1: -50.5, z0: -38, z1: 60, h: (x) => WEST_Y - (AG.rise * (-50 - x)) / FLANK.width - 2.9, blend: 3 },
  // Agricultural terraces slope (terrain sits just under the terrace tops)
  {
    x0: AG.x0, x1: AG.x1, z0: AG_Z_END, z1: AG.zStart,
    h: (_x, z) => ((AG.zStart - z) / (AG.depth * AG.count)) * AG_TOP_Y - 0.4,
    blend: 2,
  },
  // Guardhouse platform at the top of the terraces
  { x0: -24, x1: 8, z0: -124, z1: AG_Z_END, h: flat(AG_TOP_Y), blend: 6 },
  // Hidden chamber floor (keeps terrain out of the room)
  { x0: 9, x1: 19, z0: -51.5, z1: -43.5, h: flat(-0.3), blend: 1 },
  // Temple of the Condor hidden chamber (aligned to the 2.5 m terrain grid; roofed by a lawn patch)
  { x0: 30, x1: 37.5, z0: -15, z1: -5, h: flat(-6.4), blend: 0.5 },
  // Sun Gate saddle
  { x0: 142, x1: 172, z0: -260, z1: -232, h: (x, z) => 74 + Math.max(0, ((x - 150) - (z + 239)) * 0.06), blend: 6 },
];

/** Named areas for the location banner. Checked in order; first match wins. */
export interface Zone { name: string; x: number; z: number; r: number; /** only below this height */ maxY?: number }
export const ZONES: Zone[] = [
  { name: 'The Condor\'s Hidden Chamber', x: 33.75, z: -10, r: 4.6, maxY: -4 },
  { name: 'Temple of the Three Windows', x: -27, z: 32, r: 5 },
  { name: 'Inti Punku · The Sun Gate', x: 150, z: -239, r: 22 },
  { name: 'The Guardhouse', x: -12, z: -115, r: 16 },
  { name: 'Intihuatana', x: -30, z: 60, r: 12 },
  { name: 'Temple of the Sun', x: -32, z: -12, r: 12 },
  { name: 'Sacred Plaza', x: -32, z: 32, r: 14 },
  { name: 'Temple of the Condor', x: 34, z: -20, r: 12 },
  { name: 'Sacred Rock', x: 0, z: 78, r: 12 },
  { name: 'Main Plaza', x: 0, z: 12, r: 26 },
  { name: 'Eastern Residential Sector', x: 36, z: 25, r: 26 },
  { name: 'The Hidden Chamber', x: 14, z: -47.5, r: 3.2, maxY: 1.5 },
  { name: 'The Carved Doorway', x: 14, z: -40, r: 8 },
  { name: 'Agricultural Terraces', x: -2, z: -75, r: 40 },
  { name: 'The Inca Trail', x: 80, z: -175, r: 120 },
];
