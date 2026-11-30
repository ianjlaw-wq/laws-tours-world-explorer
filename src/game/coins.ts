// Gold coin layout and the walking routes between the four puzzles (Milestone E).
//
// Coins come in groups. The first trail (Milestone C, ids mp-coin-01..15, unchanged so old saves
// keep their collected coins) leads to the carved doorway. Each later trail appears once the
// previous puzzle's treasure has been taken, and leads to the next puzzle. Hidden coins reward
// exploration and are visible from the transformation onwards.

import type { P2 } from './nav';

export type CoinGroup = 'p1' | 'p2' | 'p3' | 'p4' | 'hidden';
export interface CoinSpot { id: string; x: number; z: number; /** feet height hint for the ground query */ y: number; group: CoinGroup }

/** [x, z, ground height hint] */
type RP = [number, number, number];

/** Carved doorway -> Temple of the Three Windows (Main Plaza, western steps, round the quarry). */
export const ROUTE_P2: RP[] = [
  [14, -35.5, 0], [8, -26, 0], [-2, -12, 0], [-10, -2, 0], [-14.6, 2, 0], [-21, 2, 4], [-23, 5, 4], [-23.6, 12, 4],
  [-23.8, 21.5, 4], [-27, 23.6, 4], [-31.3, 24.2, 4], [-31.3, 29.5, 4], [-28.4, 32, 4],
];
/** Three Windows -> top of the Intihuatana. */
export const ROUTE_P3: RP[] = [
  [-28.4, 32, 4], [-31, 31, 4], [-31.5, 40, 4], [-32, 47, 4], [-32, 49.3, 4], [-32, 52.6, 6.5], [-32, 55.4, 9],
  [-32, 58.4, 11.5], [-32, 59.3, 11.5],
];
/** Intihuatana -> western steps -> across the Main Plaza -> eastern steps -> niche wall of the Condor. */
export const ROUTE_P4: RP[] = [
  [-32, 59.3, 11.5], [-32, 52.6, 6.5], [-32, 48, 4], [-27, 41, 4], [-22, 40, 4], [-15.4, 40, 0.6], [-8, 32, 0.6],
  [0, 16, 0.6], [4, 10, 0], [14, -2, 0], [19.5, -6, 0], [24.6, -6, -2], [27.5, -10, -2], [27.8, -17.4, -2],
];
/** Niche wall -> over the head stone -> down the stairwell into the chamber. */
export const ROUTE_P4IN: RP[] = [
  [27.8, -17.4, -2], [31.5, -18.6, -2], [34, -18.4, -1.7], [34, -16.4, -2.3], [34, -13, -6], [33.75, -8.6, -6.2],
];

export const routeXZ = (r: RP[]): P2[] => r.map(([x, z]) => [x, z]);

/** Evenly spaced coins along a route (skipping the first `start` metres and the last `end`). */
function trail(prefix: string, group: CoinGroup, r: RP[], spacing: number, start: number, end: number): CoinSpot[] {
  const out: CoinSpot[] = [];
  const cum = [0];
  for (let i = 1; i < r.length; i++) cum.push(cum[i - 1] + Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]));
  const total = cum[cum.length - 1];
  let n = 0;
  for (let s = start; s <= total - end; s += spacing) {
    let i = 0;
    while (i < r.length - 2 && cum[i + 1] < s) i++;
    const t = (s - cum[i]) / (cum[i + 1] - cum[i] || 1);
    const a = r[i], b = r[i + 1];
    out.push({
      id: `${prefix}-${String(++n).padStart(2, '0')}`, group,
      x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, y: Math.max(a[2], b[2]),
    });
  }
  return out;
}

/** Hidden coins: off the main routes, in corners worth exploring. */
const HIDDEN: Array<[number, number, number]> = [
  [146, -233, 74], // just through the Sun Gate
  [88, -182, 56], // the trail overlook
  [-19, -120, 25.5], // behind the guardhouse
  [-28, -77, 30], // far west of the terraces
  [26, -58, 30], // far east of the terraces
  [-33, -12, 7], // inside the Temple of the Sun
  [-35, 1, 5], // the royal residence
  [-40, 32, 5], // the Main Temple, by the altar
  [-36, 22.4, 5], // the quarry
  [-38, 67, 10], // second tier of the Intihuatana hill
  [-46, 46, 5], // a house in the upper sector
  [-12, 75.5, 1], // western wayrona by the Sacred Rock
  [12, 75.5, 1], // eastern wayrona
  [7, 71, 1], // in front of the Sacred Rock
  [43, 22, -1], // a roofed house in the residential sector
  [30, 50, -1], // northern residential house
  [43, -30, -1], // the house south of the Condor
  [56, 10, -6], // eastern flank terrace
  [-60, 20, -2], // western flank terrace
  [31, -7, -6], // inside the condor's chamber
];

export function coinLayout(p1: CoinSpot[]): CoinSpot[] {
  return [
    ...p1,
    ...trail('mp-w', 'p2', ROUTE_P2, 5.2, 5, 4),
    ...trail('mp-i', 'p3', ROUTE_P3, 4.2, 4, 2),
    ...trail('mp-c', 'p4', ROUTE_P4, 6.5, 6, 3),
    ...HIDDEN.map(([x, z, y], i) => ({ id: `mp-h-${String(i + 1).padStart(2, '0')}`, x, z, y, group: 'hidden' as CoinGroup })),
  ];
}
