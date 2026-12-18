import type { GridGeneratedPuzzle, PuzzleCell, PuzzleDifficulty } from "../../catalog/types";
import { createRandom } from "../shared";

export const minesweeperProfiles = {
  Easy: { width: 8, height: 8, mines: 8 },
  Medium: { width: 10, height: 10, mines: 18 },
  Hard: { width: 12, height: 12, mines: 30 },
  Expert: { width: 12, height: 16, mines: 48 },
} satisfies Record<PuzzleDifficulty, { width: number; height: number; mines: number }>;

export const mineCount = (board: GridGeneratedPuzzle) => minesweeperProfiles[board.difficulty ?? "Medium"].mines;

// Only these mutable cell values are persisted. S records the first reveal;
// the minefield and its clues are reconstructed, never serialized.
export const isRevealed = (value: string) => value === "S" || value === "R";
export const neighbors = (index: number, width: number, height: number) => {
  const row = Math.floor(index / width), column = index % width;
  const result: number[] = [];
  for (let y = Math.max(0, row - 1); y <= Math.min(height - 1, row + 1); y++) {
    for (let x = Math.max(0, column - 1); x <= Math.min(width - 1, column + 1); x++) {
      const next = y * width + x;
      if (next !== index) result.push(next);
    }
  }
  return result;
};

export const generateMinefield = (board: GridGeneratedPuzzle, first: number) => {
  const { width, height, seed, difficulty } = board;
  const safe = new Set([first, ...neighbors(first, width, height)]);
  const candidates = Array.from({ length: width * height }, (_, index) => index).filter(index => !safe.has(index));
  const random = createRandom(JSON.stringify(["minesweeper", seed, difficulty, width, height, first]));
  const count = mineCount(board);
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(random() * (candidates.length - i));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const mines = new Set(candidates.slice(0, count));
  return Array.from({ length: width * height }, (_, index) =>
    mines.has(index) ? -1 : neighbors(index, width, height).filter(next => mines.has(next)).length);
};

export const getMinefield = (board: GridGeneratedPuzzle, cells: readonly PuzzleCell[]) => {
  const first = cells.findIndex(cell => cell.value === "S");
  return first < 0 ? null : generateMinefield(board, first);
};

export const mineOutcome = (board: GridGeneratedPuzzle, cells: readonly PuzzleCell[]) =>
  cells.some(cell => cell.value === "X") ? "failed" :
    cells.filter(cell => isRevealed(cell.value)).length === board.width * board.height - mineCount(board) ? "solved" : "playing";

export type MineAction = "reveal" | "flag";
export const playMineAction = (board: GridGeneratedPuzzle, cells: PuzzleCell[], index: number, action: MineAction): PuzzleCell[] | null => {
  const cell = cells[index];
  if (!cell || mineOutcome(board, cells) !== "playing") return null;
  const values = cells.map(cell => cell.value);
  if (action === "flag") {
    if (cell.value !== "" && cell.value !== "F") return null;
    values[index] = cell.value === "F" ? "" : "F";
  } else {
    if (cell.value === "F") return null;
    let field = getMinefield(board, cells);
    let queue = [index];
    if (!field) {
      field = generateMinefield(board, index);
      values[index] = "S";
      queue = neighbors(index, board.width, board.height);
    } else if (isRevealed(cell.value)) {
      const adjacent = neighbors(index, board.width, board.height);
      if (field[index] <= 0 || adjacent.filter(i => values[i] === "F").length !== field[index]) return null;
      queue = adjacent;
    }
    // Expand precisely the connected zero region and its numbered boundary.
    // Flagged cells are never opened, even by a chord.
    for (let cursor = 0; cursor < queue.length; cursor++) {
      const next = queue[cursor];
      if (values[next] !== "") continue;
      if (field[next] === -1) {
        values[next] = "X";
        break;
      }
      values[next] = "R";
      if (field[next] === 0) queue.push(...neighbors(next, board.width, board.height));
    }
  }
  if (values.every((value, i) => value === cells[i].value)) return null;
  return cells.map((cell, i) => cell.value === values[i] ? cell : { ...cell, value: values[i] });
};

// Validate restored progress against the deterministic field, including
// malformed or multiple opening anchors and impossible revealed mines.
export const isValidMineProgress = (board: GridGeneratedPuzzle, cells: readonly PuzzleCell[]) => {
  if (cells.length !== board.width * board.height || cells.some(cell => !["", "F", "S", "R", "X"].includes(cell.value))) return false;
  const starts = cells.filter(cell => cell.value === "S").length;
  const hits = cells.filter(cell => cell.value === "X").length;
  if (starts > 1 || hits > 1) return false;
  if (starts === 0) return cells.every(cell => cell.value === "" || cell.value === "F");
  const field = getMinefield(board, cells)!;
  return cells.every((cell, i) => isRevealed(cell.value) ? field[i] >= 0 : cell.value === "X" ? field[i] === -1 : true);
};
