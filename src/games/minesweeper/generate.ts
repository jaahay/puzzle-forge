import type { PuzzleGenerationParams } from "../../catalog/types";
import { createGeneratedPuzzle, normalizeSeed } from "../shared";
import { minesweeperProfiles, generateMinefield } from "./rules";

export const generateMinesweeper = ({ seed, difficulty = "Medium" }: PuzzleGenerationParams) => {
  const { width, height } = minesweeperProfiles[difficulty];
  seed = normalizeSeed(seed);
  const puzzle = createGeneratedPuzzle({
    id: `minesweeper:${seed}:${difficulty}`, puzzleId: "minesweeper",
    title: "Minesweeper", seed, difficulty, width, height,
    cells: Array.from({ length: width * height }, (_, index) => ({
      row: Math.floor(index / width), column: index % width, value: "", locked: false, tone: "empty",
    })),
  });
  // Fingerprint the entire deterministic family, not just the empty grid.
  let hash = 0x811c9dc5;
  for (let first = 0; first < puzzle.cells.length; first++) {
    for (const clue of generateMinefield(puzzle, first)) {
      hash = Math.imul(hash ^ (clue + 1), 0x01000193);
    }
  }
  return { ...puzzle, checksum: `${puzzle.checksum}-${(hash >>> 0).toString(36)}` };
};
