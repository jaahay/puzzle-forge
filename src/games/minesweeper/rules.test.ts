import { describe, expect, it } from "vitest";
import type { PuzzleDifficulty } from "../../catalog/types";
import { generateMinesweeper } from "./generate";
import { generateMinefield, getMinefield, isRevealed, isValidMineProgress, mineOutcome, minesweeperProfiles, neighbors, playMineAction } from "./rules";

const generate = (difficulty: PuzzleDifficulty = "Medium", seed = "mine-test") =>
  generateMinesweeper({ puzzleId: "minesweeper", seed, difficulty, width: 10, height: 10 });

describe("Minesweeper rules", () => {
  it("generates exact mine counts and correct clues with safe openings at every position", () => {
    for (const difficulty of Object.keys(minesweeperProfiles) as PuzzleDifficulty[]) {
      const board = generate(difficulty);
      const { width, height, mines } = minesweeperProfiles[difficulty];
      expect([board.width, board.height]).toEqual([width, height]);
      for (let first = 0; first < width * height; first++) {
        const field = generateMinefield(board, first);
        expect(field[first]).toBe(0);
        expect(field.filter(n => n === -1)).toHaveLength(mines);
        expect(neighbors(first, width, height).every(i => field[i] >= 0)).toBe(true);
        expect(field.every((n, i) => n === -1 || n === neighbors(i, width, height).filter(j => field[j] === -1).length)).toBe(true);
      }
    }
  });

  it("does not wrap neighbors across rows", () => {
    expect(neighbors(0, 8, 8)).toEqual([1, 8, 9]);
    expect(neighbors(7, 8, 8)).toEqual([6, 14, 15]);
  });

  it("keeps flags safe, expands zero regions and chooses the field only on reveal", () => {
    const board = generate();
    const initial = board.cells;
    const flagged = playMineAction(board, initial, 1, "flag")!;
    expect(getMinefield(board, flagged)).toBeNull();
    expect(playMineAction(board, flagged, 1, "reveal")).toBeNull();
    const opened = playMineAction(board, flagged, 0, "reveal")!;
    const field = getMinefield(board, opened)!;
    expect(field).toEqual(generateMinefield(board, 0));
    expect(opened[0].value).toBe("S");
    expect(opened[1].value).toBe("F");
    expect(opened.filter(cell => isRevealed(cell.value)).length).toBeGreaterThan(2);
    expect(isValidMineProgress(board, opened)).toBe(true);
    expect(playMineAction(board, opened, 0, "flag")).toBeNull();
    const state = playMineAction(board, opened, 1, "flag")!;
    expect(state[1].value).toBe("");
    expect(playMineAction(board, state, 1, "reveal")![1].value).toBe("R");
  });

  it("chords correctly flagged clues and loses if the same number of flags is wrong", () => {
    const board = generate();
    const field = generateMinefield(board, 0);
    // Construct a reachable-style local progress snapshot to isolate chord semantics.
    const target = field.findIndex((n, i) => n > 0 && neighbors(i, board.width, board.height).some(j => field[j] >= 0 && j !== 0));
    const local = board.cells.map((cell, i) => ({ ...cell, value: i === 0 ? "S" : i === target ? "R" : "" }));
    const adj = neighbors(target, board.width, board.height);
    const covered = adj.filter(i => local[i].value === "");
    expect(playMineAction(board, local, target, "reveal")).toBeNull();
    const correct = local.map((cell, i) => covered.includes(i) && field[i] === -1 ? { ...cell, value: "F" } : cell);
    // A flag action on an already revealed number must never chord.
    expect(playMineAction(board, correct, target, "flag")).toBeNull();
    const revealed = playMineAction(board, correct, target, "reveal")!;
    expect(covered.every(i => field[i] === -1 ? revealed[i].value === "F" : isRevealed(revealed[i].value))).toBe(true);
    const badIndex = covered.find(i => field[i] >= 0)!;
    const mineIndex = covered.find(i => field[i] === -1)!;
    const wrong = correct.map((cell, i) => i === badIndex ? { ...cell, value: "F" } : i === mineIndex ? { ...cell, value: "" } : cell);
    const failed = playMineAction(board, wrong, target, "reveal")!;
    expect(mineOutcome(board, failed)).toBe("failed");
    expect(failed[mineIndex].value).toBe("X");
    expect(playMineAction(board, failed, badIndex, "flag")).toBeNull();
  });

  it("wins when every safe cell is revealed without needing to flag mines", () => {
    const board = generate();
    let cells = playMineAction(board, board.cells, 0, "reveal")!;
    const field = getMinefield(board, cells)!;
    for (const [i, n] of field.entries()) {
      if (n >= 0 && !isRevealed(cells[i].value)) cells = playMineAction(board, cells, i, "reveal")!;
    }
    expect(mineOutcome(board, cells)).toBe("solved");
    expect(cells.filter(c => c.value === "F")).toHaveLength(0);
    expect(playMineAction(board, cells, field.indexOf(-1), "reveal")).toBeNull();
    expect(isValidMineProgress(board, cells)).toBe(true);
  });

  it("rejects impossible markers and distinguishes seeded fields", () => {
    const board = generate();
    expect(generate().checksum).toBe(board.checksum);
    expect(generate("Medium", "different").checksum).not.toBe(board.checksum);
    const cells = playMineAction(board, board.cells, 0, "reveal")!;
    const field = getMinefield(board, cells)!;
    const mine = field.indexOf(-1);
    const invalid = (index: number, value: string) => cells.map((cell, i) => i === index ? { ...cell, value } : cell);
    expect(isValidMineProgress(board, invalid(0, "R"))).toBe(false);
    expect(isValidMineProgress(board, invalid(1, "S"))).toBe(false);
    expect(isValidMineProgress(board, invalid(mine, "R"))).toBe(false);
    expect(isValidMineProgress(board, invalid(1, "X"))).toBe(false);
    const failed = playMineAction(board, cells, mine, "reveal")!;
    expect(isValidMineProgress(board, failed)).toBe(true);
    expect(mineOutcome(board, failed)).toBe("failed");
  });
});
