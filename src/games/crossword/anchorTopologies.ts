import { createRandom } from "../shared";
import { buildCrosswordTopology, buildCrosswordTopologyFromMask, isCrosswordMaskValid, type CrosswordTopology } from "./model";
import { enumerateCrosswordRowPatterns, type CrosswordRowPattern } from "./rowTopology";

// Independently generated, experimentally filled full-size geometries.
// These are optional composition candidates, not prefilled puzzles or a
// restriction on the procedural portfolio. Each still uses the same solver.
export const fullSizeAnchorTopologies = [
  [
    "#...#.....##...",
    "#...#.....##...",
    "#...#.....##...",
    "###............",
    "#......##.....#",
    ".....####.....#",
    "...#.....######",
    "...#.....###...",
    "#...#....##....",
    "#......##......",
    "###.....#......",
    "#...........###",
    ".....##...#....",
    "....###...#....",
    "...####...##...",
  ],
  [
    ".....#....##...",
    ".....#....##...",
    ".....#....##...",
    "...##.....##...",
    "...#....##.....",
    "#.......##.....",
    "###...##....###",
    "#.........#...#",
    "....##....#....",
    "...#.....#.....",
    "......##...#...",
    "#.......#......",
    "#...#...#.....#",
    "#####...#...###",
    "#####...#...###",
  ],
  [
    "...#...#...#...",
    "...#...#...#...",
    "...#...#...#...",
    ".........###...",
    ".....#...#.....",
    "#.....#......##",
    "#####...#...###",
    "...#...#......#",
    ".....#...##....",
    ".....#...###...",
    "....#.....#....",
    "###............",
    "......###......",
    "......###...###",
    "...######...###",
  ],
  [
    ".....#....#...#",
    ".....#....#...#",
    ".....#....#...#",
    "...###.........",
    "....#....#.....",
    "......#....#...",
    "###....##...###",
    "...#....#......",
    ".....#...#.....",
    ".....##...#....",
    "....#......#...",
    "............###",
    "...#....#.....#",
    "####...##.....#",
    "####...##.....#",
  ],
].map(buildCrosswordTopology);

// Construct a rotationally symmetric pair of long entries without requiring
// the surrounding runs to be long as well. Sample the first seven rows,
// solve the central seam exactly, and reflect the upper half by 180 degrees.
const size = 15;
const middle = 7;
const fullRow = (1 << size) - 1;
const reverseRow = (mask: number): number => {
  let result = 0;
  for (let col = 0; col < size; col++) result = (result << 1) | ((mask >> col) & 1);
  return result;
};

const sampleSymmetricAnchorMask = (
  ordinary: readonly CrosswordRowPattern[],
  anchored: readonly CrosswordRowPattern[],
  center: readonly CrosswordRowPattern[],
  allowed: ReadonlySet<number>,
  cap: number,
  anchorRow: number,
  random: () => number,
): boolean[] | null => {
  const rows: number[] = [];
  const runs = Array<number>(size).fill(0);
  const choose = (
    patterns: readonly CrosswordRowPattern[], eligible: (mask: number) => boolean,
  ): number | undefined => {
    const target = Math.round(size * (0.68 + random() * 0.12));
    let distance = Infinity;
    const best: number[] = [];
    for (const { mask, open } of patterns) {
      if (!eligible(mask)) continue;
      const difference = Math.abs(open - target);
      if (difference > distance) continue;
      if (difference < distance) {
        distance = difference;
        best.length = 0;
      }
      best.push(mask);
    }
    return best.length ? best[Math.floor(random() * best.length)] : undefined;
  };
  for (let row = 0; row < middle; row++) {
    let mustOpen = 0;
    let mayOpen = 0;
    for (let col = 0; col < size; col++) {
      if (runs[col] && !allowed.has(runs[col])) mustOpen |= 1 << col;
      if (runs[col] < cap) mayOpen |= 1 << col;
    }
    const previous = rows.at(-1);
    const mask = choose(row === anchorRow ? anchored : ordinary, mask =>
      (mask & mustOpen) === mustOpen && !(mask & ~mayOpen) &&
      (previous === undefined || Boolean(mask & previous)));
    if (mask === undefined) return null;
    rows.push(mask);
    for (let col = 0; col < size; col++) runs[col] = mask & (1 << col) ? runs[col] + 1 : 0;
  }
  // A central open cell joins the unfinished runs at opposing columns.
  // A central block must legally terminate each run independently.
  const last = rows[middle - 1];
  const reflectedLast = reverseRow(last);
  const seam = choose(center, mask => {
    if (!(mask & last) || !(mask & reflectedLast)) return false;
    for (let col = 0; col < size; col++) {
      const above = runs[col];
      const below = runs[size - 1 - col];
      if (mask & (1 << col)) {
        if (!allowed.has(above + below + 1)) return false;
      } else if ((above && !allowed.has(above)) || (below && !allowed.has(below))) {
        return false;
      }
    }
    return true;
  });
  if (seam === undefined) return null;
  const complete = [...rows, seam, ...rows.slice().reverse().map(reverseRow)];
  if (complete.reduce((used, mask) => used | mask, 0) !== fullRow) return null;
  const blocks = Array.from({ length: size * size }, (_, cell) =>
    !(complete[Math.floor(cell / size)] & (1 << (cell % size))));
  return isCrosswordMaskValid(blocks, size, size) ? blocks : null;
};

// At most one proposal per run cap, with a finite mask-sampling allowance.
// The seed independently selects the anchor row and orientation. The same
// complete-layout validator and fill solver remain authoritative.
export function* generateSymmetricAnchorTopologies(
  availableLengths: ReadonlySet<number>, seed: string,
): IterableIterator<CrosswordTopology> {
  const longLengths = [...availableLengths].filter(length => length >= 9 && length <= 12);
  if (!longLengths.length) return;
  for (const cap of [6, 5]) {
    const ordinaryLengths = [...availableLengths].filter(length => length >= 3 && length <= cap);
    if (!ordinaryLengths.length) continue;
    const lengths = [...ordinaryLengths, ...longLengths].sort((a, b) => a - b);
    const patterns = enumerateCrosswordRowPatterns(size, lengths);
    const ordinary = patterns.filter(pattern => pattern.longest <= cap);
    const anchored = patterns.filter(pattern => pattern.longest >= 9);
    const center = ordinary.filter(pattern => pattern.mask === reverseRow(pattern.mask));
    if (!ordinary.length || !anchored.length || !center.length) continue;
    const allowed = new Set(ordinaryLengths);
    const random = createRandom(`${seed}:symmetric-anchors:${cap}`);
    const anchorRow = 3 + Math.floor(random() * 2);
    const transpose = random() < 0.5;
    for (let attempt = 0; attempt < 128; attempt++) {
      const blocks = sampleSymmetricAnchorMask(ordinary, anchored, center, allowed, cap, anchorRow, random);
      if (!blocks) continue;
      const oriented = transpose
        ? blocks.map((_, cell) => blocks[(cell % size) * size + Math.floor(cell / size)])
        : blocks;
      yield buildCrosswordTopologyFromMask(oriented, size, size);
      break;
    }
  }
}
