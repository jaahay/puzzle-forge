import type { CrosswordBoard, CrosswordDirection } from "./model";
import { isCrosswordCell, isCrosswordComplete, writeCrosswordLetter, type CrosswordProgress } from "./progress";

export type CrosswordSelection = { cell: number; direction: CrosswordDirection };
export type CrosswordAction = { selection: CrosswordSelection; progress: CrosswordProgress };
type CluedEntry = CrosswordBoard["entries"][number];

// Topology emits entries in clue-number order. Preserve that order within
// each direction, and share the grouping between traversal and presentation.
export const crosswordClueGroups = (board: CrosswordBoard) =>
  (["across", "down"] as const).map(direction => ({
    direction, entries: board.entries.filter(entry => entry.direction === direction),
  }));

export const initialCrosswordSelection = (board: CrosswordBoard): CrosswordSelection => ({
  cell: board.blocks.findIndex(block => !block), direction: "across",
});

const opposite = (direction: CrosswordDirection): CrosswordDirection =>
  direction === "across" ? "down" : "across";

export const activeCrosswordEntry = (board: CrosswordBoard, selection: CrosswordSelection) =>
  board.entries.find(entry => entry.direction === selection.direction && entry.cells.includes(selection.cell));

export const crossingCrosswordEntry = (board: CrosswordBoard, selection: CrosswordSelection) =>
  activeCrosswordEntry(board, { ...selection, direction: opposite(selection.direction) });

export const selectCrosswordCell = (
  board: CrosswordBoard, selection: CrosswordSelection, cell: number, toggleOnReselect = false,
): CrosswordSelection => {
  if (!isCrosswordCell(board, cell)) return selection;
  return cell === selection.cell
    ? toggleOnReselect ? { cell, direction: opposite(selection.direction) } : selection
    : { cell, direction: selection.direction };
};

const selectionForEntry = (
  entry: CluedEntry, progress: CrosswordProgress, selection: CrosswordSelection,
): CrosswordSelection => ({
  cell: entry.cells.includes(selection.cell)
    ? selection.cell
    : entry.cells.find(index => progress.letters[index] === ".") ?? entry.cells[0],
  direction: entry.direction,
});

export const selectCrosswordEntry = (
  board: CrosswordBoard, progress: CrosswordProgress, selection: CrosswordSelection,
  number: number, direction: CrosswordDirection,
): CrosswordSelection => {
  const entry = board.entries.find(candidate => candidate.number === number && candidate.direction === direction);
  return entry ? selectionForEntry(entry, progress, selection) : selection;
};

const moveWithinEntry = (entry: CluedEntry, selection: CrosswordSelection, key: string): CrosswordSelection | null => {
  const direction = key === "ArrowLeft" || key === "ArrowRight" ? "across"
    : key === "ArrowUp" || key === "ArrowDown" ? "down" : null;
  if (!direction) return null;
  if (direction !== selection.direction) return { ...selection, direction };
  const step = key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1;
  const cell = entry.cells[entry.cells.indexOf(selection.cell) + step];
  return cell === undefined ? selection : { ...selection, cell };
};

const moveBetweenEntries = (
  board: CrosswordBoard, progress: CrosswordProgress, selection: CrosswordSelection,
  entry: CluedEntry, step: number,
): CrosswordSelection => {
  const entries = crosswordClueGroups(board).flatMap(group => group.entries);
  const index = entries.indexOf(entry);
  return selectionForEntry(entries[(index + step + entries.length) % entries.length], progress, selection);
};

// Hardware and puzzle-owned keys share the same transition. Navigation is
// transient; only a changed progress value becomes a session action.
export const applyCrosswordKey = (
  board: CrosswordBoard, progress: CrosswordProgress, selection: CrosswordSelection, key: string,
): CrosswordAction | null => {
  if (progress.baselineChecksum !== board.checksum || !isCrosswordCell(board, selection.cell)) return null;
  const entry = activeCrosswordEntry(board, selection);
  if (!entry) return null;
  const movement = moveWithinEntry(entry, selection, key);
  if (movement) return { selection: movement, progress };
  if (key === "Enter" || key === "Shift+Enter") {
    return { selection: moveBetweenEntries(board, progress, selection, entry, key === "Enter" ? 1 : -1), progress };
  }
  if (key === " ") {
    return { selection: { ...selection, direction: opposite(selection.direction) }, progress };
  }
  if (key === "Home" || key === "End") {
    return { selection: { ...selection, cell: key === "Home" ? entry.cells[0] : entry.cells[entry.cells.length - 1] }, progress };
  }
  if (isCrosswordComplete(board, progress)) return null;
  const index = entry.cells.indexOf(selection.cell);
  if (key === "Backspace" || key === "Delete") {
    const cell = key === "Backspace" && progress.letters[selection.cell] === "." && index > 0
      ? entry.cells[index - 1] : selection.cell;
    return { selection: { ...selection, cell }, progress: writeCrosswordLetter(board, progress, cell, ".") };
  }
  if (!/^[a-zA-Z]$/.test(key)) return null;
  const next = writeCrosswordLetter(board, progress, selection.cell, key.toUpperCase());
  // Filling a blank respects letters already supplied by crossings. Overwriting
  // a filled cell instead advances sequentially, allowing a full answer rewrite.
  const following = entry.cells.slice(index + 1);
  const cell = progress.letters[selection.cell] === "."
    ? following.find(candidate => next.letters[candidate] === ".") ?? selection.cell
    : following[0] ?? selection.cell;
  return { selection: { ...selection, cell }, progress: next };
};
