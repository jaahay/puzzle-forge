import type { PuzzleDifficulty } from "../../catalog/types";

export const calcudokuProfiles: Record<PuzzleDifficulty, { size: number; maxCageSize: number; targetCages: number }> = {
  Easy: { size: 4, maxCageSize: 2, targetCages: 10 },
  Medium: { size: 5, maxCageSize: 3, targetCages: 12 },
  Hard: { size: 6, maxCageSize: 3, targetCages: 15 },
  Expert: { size: 6, maxCageSize: 4, targetCages: 11 },
};
