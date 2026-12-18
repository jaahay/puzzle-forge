import { describe, expect, it } from "vitest";
import { generateCalcudoku } from "./generate";
import { cageResult, countCalcudokuSolutions, toggleCandidate, validCalcudokuEntry } from "./rules";
import { calcudokuProfiles } from "./profiles";
import type { PuzzleDifficulty } from "../../catalog/types";
import { prepareGridCells } from "../../interactions/gridRules";
import { checkGridAnswer, isGridPuzzleSolved } from "../../interactions/gridChecking";

describe("Calcudoku generation", () => {
  it("constructs deterministic, connected, unique arithmetic puzzles across profiles", () => {
    const operators = new Set<string>();
    for (const difficulty of Object.keys(calcudokuProfiles) as PuzzleDifficulty[]) {
      for (let n = 0; n < 15; n++) {
        const { size, maxCageSize } = calcudokuProfiles[difficulty];
        const request = { puzzleId: "calcudoku" as const, seed: `test-${n}`, width: size, height: size, difficulty };
        const puzzle = generateCalcudoku(request);
        const solution = puzzle.answerKey!.map(Number);
        const cages = puzzle.arithmeticCages!;
        expect(puzzle.width).toBe(size);
        expect(generateCalcudoku(request).checksum).toBe(puzzle.checksum);
        expect(cages.flatMap(cage => cage.cells).sort((a, b) => a-b)).toEqual(Array.from({ length: size * size }, (_, i) => i));
        expect(puzzle.cells.filter(cell => !cell.locked).length).toBeGreaterThan(size);
        for (let i = 0; i < size; i++) {
          expect(new Set(solution.slice(i * size, (i + 1) * size)).size).toBe(size);
          expect(new Set(solution.filter((_, j) => j % size === i)).size).toBe(size);
        }
        for (const cage of cages) {
          operators.add(cage.operator);
          expect(cage.cells.length).toBeLessThanOrEqual(maxCageSize);
          if (cage.operator === "−" || cage.operator === "÷") expect(cage.cells.length).toBe(2);
          expect(cageResult(cage.operator, cage.cells.map(i => solution[i]))).toBe(cage.target);
          const connected = new Set([cage.cells[0]]);
          for (let iteration = 0; iteration < cage.cells.length; iteration++) {
            for (const cell of cage.cells) if ([...connected].some(other =>
              Math.abs(Math.floor(cell / size) - Math.floor(other / size)) + Math.abs(cell % size - other % size) === 1)) connected.add(cell);
          }
          expect(connected.size).toBe(cage.cells.length);
        }
        expect(countCalcudokuSolutions(size, cages)).toBe(1);
        const cells = prepareGridCells(puzzle);
        expect(isGridPuzzleSolved(puzzle, cells)).toBe(false);
        const solved = cells.map((cell, i) => ({ ...cell, value: String(solution[i]) }));
        expect(isGridPuzzleSolved(puzzle, solved)).toBe(true);
        const wrong = cells.findIndex(cell => !cell.locked);
        cells[wrong].value = String(solution[wrong] % size + 1);
        expect(checkGridAnswer(puzzle, cells).cells[wrong].tone).toBe("hint");
      }
    }
    expect(operators).toEqual(new Set(["=", "+", "−", "×", "÷"]));
  });

  it("counts alternative completions rather than assuming uniqueness", () => {
    expect(countCalcudokuSolutions(2, [
      { cells: [0, 1], operator: "+", target: 3 },
      { cells: [2, 3], operator: "+", target: 3 },
    ])).toBe(2);
    expect(countCalcudokuSolutions(2, [
      { cells: [0, 1], operator: "×", target: 4 },
      { cells: [2, 3], operator: "+", target: 3 },
    ])).toBe(0);
  });

  it("validates notes separately from numbers", () => {
    expect(toggleCandidate("13", "2")).toBe("123");
    expect(toggleCandidate("123", "2")).toBe("13");
    expect(validCalcudokuEntry(4, "", "13")).toBe(true);
    expect(validCalcudokuEntry(4, "2", "13")).toBe(false);
    expect(validCalcudokuEntry(4, "", "33")).toBe(false);
    expect(validCalcudokuEntry(4, "5")).toBe(false);
  });
});
