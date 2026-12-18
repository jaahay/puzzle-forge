import type { GridGeneratedPuzzle, PuzzleGenerationParams } from "../../catalog/types";
import { createGeneratedPuzzle, createRandom, normalizeDimension, normalizeSeed } from "../shared";
import { isSingleLoop, makeTopology, type Topology } from "./rules";
import { countLoopSolutions } from "./solve";

const density = { Easy: .86, Medium: .70, Hard: .55, Expert: .42 };
const shuffled = (length: number, random: () => number) => {
  const items = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
};

const makeLoop = (topology: Topology, random: () => number) => {
  const values = new Uint8Array(topology.edges.length);
  const area = topology.faces.length;
  const occupied = new Set<number>();
  // Grow a polyomino by toggling a cell perimeter only if its boundary stays
  // a single loop (reject holes, disconnected regions and corner pinches).
  const toggle = (i: number) => { for (const edge of topology.faces[i]) values[edge] ^= 1; };
  const first = Math.floor(random() * area);
  toggle(first); occupied.add(first);
  const target = Math.floor(area * (.40 + random() * .25));
  while (occupied.size < target) {
    let added = false;
    for (const i of shuffled(area, random)) {
      if (occupied.has(i) || !topology.faces[i].some(e => values[e] === 1)) continue;
      toggle(i);
      if (isSingleLoop(topology, values)) { occupied.add(i); added = true; break; }
      toggle(i);
    }
    if (!added) break;
  }
  return values;
};

export const generateSlitherlink = ({ seed, width, height, difficulty = "Medium" }: PuzzleGenerationParams): GridGeneratedPuzzle => {
  seed = normalizeSeed(seed);
  width = normalizeDimension(width, 7, 5, 10);
  height = normalizeDimension(height, 7, 5, 10);
  const topology = makeTopology(width, height);
  const random = createRandom(JSON.stringify(["slitherlink", seed, width, height]));
  for (let attempt = 0; attempt < 32; attempt++) {
    const solution = makeLoop(topology, random);
    const clues: (number | null)[] = topology.faces.map(face => face.reduce((n, e) => n + solution[e], 0));
    const proof = countLoopSolutions(topology, clues);
    if (proof.exhausted || proof.count !== 1) continue;
    const target = Math.ceil(clues.length * density[difficulty]);
    let remaining = clues.length;
    for (const i of shuffled(clues.length, random)) {
      if (remaining <= target) break;
      const previous = clues[i];
      clues[i] = null;
      const result = countLoopSolutions(topology, clues, 400);
      if (result.exhausted || result.count !== 1) clues[i] = previous;
      else remaining--;
    }
    const answerKey = Array.from(solution, edge => edge ? "line" : "");
    const puzzle = createGeneratedPuzzle({
      id: `slitherlink:${width}x${height}:${difficulty}:${seed}`,
      puzzleId: "slitherlink", title: "Slitherlink", seed, width, height, difficulty, uniqueSolution: true,
      cells: topology.edges.map(({ row, column }) => ({ row, column, value: "", locked: false, tone: "empty" })),
      answerKey,
    });
    // Preserve positions, not just the counts of each clue and edge mark.
    // The fixed-order face and edge sequences are short even on the largest board.
    const checksum = `${puzzle.checksum}:${width}x${height}:${clues.map(c => c ?? "-").join("")}:${answerKey.map(v => v ? "1" : "0").join("")}`;
    return { ...puzzle, slitherlinkClues: clues, checksum };
  }
  throw new Error("Could not construct a uniquely solvable Slitherlink for this seed and size.");
};
