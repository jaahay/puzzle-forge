import { createGeneratedPuzzle, createRandom, normalizeSeed } from "../shared";
import { pegCells, pegHoles, pegJumps, reversePegJumps, togglePegJump, type PegJump } from "./rules";

// Verified by replay in tests. The goal is one peg anywhere, not necessarily
// in the opening hole. The classic center-vacancy puzzle remains available.
const classicPairs = [
  [10,24],[15,17],[2,16],[4,2],[17,15],[14,16],[18,4],[20,18],[23,9],[2,16],
  [21,23],[23,9],[25,23],[27,25],[25,11],[4,18],[30,16],[9,23],[28,30],
  [31,29],[39,25],[34,32],[44,30],[23,37],[46,44],[44,30],[29,31],[31,33],
  [18,32],[33,31],[31,45],
];
const classicSolution = classicPairs.map(([from, to]) => pegJumps.find(j => j.from === from && j.to === to)!);
const classicPosition = pegHoles.reduce((position, i) => i === 24 ? position : position | (1n << BigInt(i)), 0n);

export const generatePegStart = (seed: string): { position: bigint; solution: PegJump[] } => {
  const random = createRandom(`${normalizeSeed(seed)}:peg-solitaire`);
  if (normalizeSeed(seed).toLowerCase() === "classic" || random() < 0.15) {
    return { position: classicPosition, solution: classicSolution };
  }
  const count = 12 + Math.floor(random() * 11);
  // Build from a single peg by undoing legal jumps. Retry stalled reverse
  // walks, then use a proven classic subposition if all walks stall.
  for (let attempt = 0; attempt < 12; attempt++) {
    let position = 1n << BigInt(pegHoles[Math.floor(random() * pegHoles.length)]);
    const solution: PegJump[] = [];
    while (solution.length < count - 1) {
      const candidates = reversePegJumps(position);
      if (!candidates.length) break;
      const jump = candidates[Math.floor(random() * candidates.length)];
      position = togglePegJump(position, jump);
      solution.unshift(jump);
    }
    if (solution.length === count - 1) return { position, solution };
  }
  let position = classicPosition;
  for (const jump of classicSolution.slice(0, 32 - count)) position = togglePegJump(position, jump);
  return { position, solution: classicSolution.slice(32 - count) };
};

export const generatePegSolitaire = ({ seed }: { seed: string }) => {
  const normalizedSeed = normalizeSeed(seed);
  const { position } = generatePegStart(normalizedSeed);
  return createGeneratedPuzzle({
    id: `peg-solitaire-${normalizedSeed}`,
    puzzleId: "peg-solitaire",
    title: "Peg Solitaire",
    seed: normalizedSeed,
    width: 7,
    height: 7,
    cells: pegCells(position),
  });
};
