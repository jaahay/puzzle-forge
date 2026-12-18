import type { GridPuzzleGenerator } from "../../catalog/types";
import { createGeneratedPuzzle, createRandom, normalizeSeed } from "../shared";
import { calcudokuProfiles } from "./profiles";
import { cageResult, countCalcudokuSolutions, type ArithmeticCage, type CageOperator } from "./rules";

const shuffle = <T>(items: T[], random: () => number) => {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
};

const latinSquare = (size: number, random: () => number) => {
  const values = Array<number>(size * size).fill(0);
  const rows = Array<number>(size).fill(0);
  const columns = Array<number>(size).fill(0);
  const digits = Array.from({ length: size }, (_, i) => i + 1);
  const search = (index: number): boolean => {
    if (index === values.length) return true;
    const row = Math.floor(index / size), column = index % size;
    for (const value of shuffle([...digits], random)) {
      const bit = 1 << value;
      if ((rows[row] | columns[column]) & bit) continue;
      rows[row] |= bit; columns[column] |= bit; values[index] = value;
      if (search(index + 1)) return true;
      rows[row] ^= bit; columns[column] ^= bit;
    }
    return false;
  };
  if (!search(0)) throw new Error("Unable to construct a Latin square.");
  return values;
};

const adjacent = (a: number, b: number, size: number) =>
  Math.abs(Math.floor(a / size) - Math.floor(b / size)) + Math.abs(a % size - b % size) === 1;

export const generateCalcudoku: GridPuzzleGenerator = ({ seed, difficulty = "Medium" }) => {
  const normalizedSeed = normalizeSeed(seed);
  const { size, maxCageSize, targetCages } = calcudokuProfiles[difficulty];
  const random = createRandom(`calcudoku:${normalizedSeed}:${difficulty}`);
  const solution = latinSquare(size, random);
  let cages: ArithmeticCage[] = solution.map((target, index) => ({ cells: [index], operator: "=", target }));

  // Begin with a unique, fully constrained board. Merge neighboring cages only
  // when the resulting arithmetic clues still prove a unique solution.
  while (cages.length > targetCages) {
    const pairs: [number, number][] = [];
    cages.forEach((a, i) => cages.forEach((b, j) => {
      if (i < j && a.cells.length + b.cells.length <= maxCageSize &&
        a.cells.some(cell => b.cells.some(other => adjacent(cell, other, size)))) pairs.push([i, j]);
    }));
    let merged = false;
    for (const [i, j] of shuffle(pairs, random)) {
      const cells = [...cages[i].cells, ...cages[j].cells].sort((a, b) => a - b);
      const values = cells.map(cell => solution[cell]);
      const operators: CageOperator[] = ["+", "×"];
      if (cells.length === 2) {
        operators.push("−");
        if (Number.isInteger(cageResult("÷", values))) operators.push("÷");
      }
      for (const operator of shuffle(operators, random)) {
        const cage = { cells, operator, target: cageResult(operator, values) };
        const proposal = [...cages.filter((_, index) => index !== i && index !== j), cage];
        if (countCalcudokuSolutions(size, proposal) !== 1) continue;
        cages = proposal;
        merged = true;
        break;
      }
      if (merged) break;
    }
    if (!merged) break;
  }
  cages.sort((a, b) => a.cells[0] - b.cells[0]);
  const singles = new Set(cages.filter(cage => cage.operator === "=").map(cage => cage.cells[0]));
  const cells = solution.map((value, index) => ({
    row: Math.floor(index / size), column: index % size,
    value: singles.has(index) ? String(value) : "",
    locked: singles.has(index), tone: singles.has(index) ? "given" as const : "empty" as const,
  }));
  const puzzle = createGeneratedPuzzle({
    id: `calcudoku-${normalizedSeed}-${difficulty}`, puzzleId: "calcudoku", title: "Calcudoku",
    seed: normalizedSeed, width: size, height: size, difficulty, uniqueSolution: true, cells, answerKey: solution.map(String),
  });
  let hash = 0x811c9dc5;
  for (const char of JSON.stringify([cages, solution])) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  return { ...puzzle, arithmeticCages: cages, checksum: `${puzzle.checksum}-${(hash >>> 0).toString(36)}` };
};
