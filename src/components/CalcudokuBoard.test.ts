import { describe, expect, it } from "vitest";
import type { PuzzleCell } from "../catalog/types";
import { canRevealCalcudokuCell } from "./CalcudokuBoard";

describe("Calcudoku reveal availability", () => {
  it("does not distinguish empty, noted, correct or incorrect editable cells", () => {
    const cell: PuzzleCell = { row: 0, column: 0, value: "", locked: false, tone: "empty" };
    for (const entry of [cell, { ...cell, candidates: "12" }, { ...cell, value: "1", tone: "answer" as const }, { ...cell, value: "2", tone: "hint" as const }]) {
      expect(canRevealCalcudokuCell(entry, false)).toBe(true);
      expect(canRevealCalcudokuCell(entry, true)).toBe(false);
    }
    expect(canRevealCalcudokuCell({ ...cell, locked: true }, false)).toBe(false);
    expect(canRevealCalcudokuCell(undefined, false)).toBe(false);
  });
});
