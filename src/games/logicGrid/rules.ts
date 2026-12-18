import type { GridGeneratedPuzzle, PuzzleCell } from "../../catalog/types";
export const isLogicMark = (value: string) => value === "" || value === "yes" || value === "no";
export const incorrectLogicMarks = (puzzle: GridGeneratedPuzzle, cells: PuzzleCell[]) =>
  cells.flatMap((cell,i) => cell.value && cell.value !== puzzle.answerKey?.[i] ? [i] : []);

// Positive marks form equivalence classes. Infer only from explicit matches,
// never the hidden solution. If the player has contradictory matches, leave
// the board exactly as entered so the contradiction can be corrected.
export const derivedLogicMarks = (puzzle: GridGeneratedPuzzle, cells: PuzzleCell[]): string[] => {
  const roots = Array.from({length:puzzle.width * puzzle.height}, (_,i) => i);
  const root = (i:number):number => roots[i] === i ? i : root(roots[i]);
  for (const cell of cells) if (cell.value === "yes") roots[root(cell.row)] = root(cell.column);
  const groups = new Map<number, Set<number>>();
  for (let i=0; i<roots.length; i++) {
    const r = root(i), category = Math.floor(i/puzzle.width);
    const seen = groups.get(r) ?? new Set<number>();
    if (seen.has(category)) return cells.map(cell => cell.value);
    seen.add(category); groups.set(r,seen);
  }
  return cells.map(cell => {
    if (cell.value) return cell.value;
    const a = root(cell.row), b = root(cell.column);
    if (a === b) return "yes";
    const ga = groups.get(a)!, gb = groups.get(b)!;
    return [...ga].some(c => gb.has(c)) ? "no" : "";
  });
};

export const isLogicGridSolved = (puzzle: GridGeneratedPuzzle, cells: PuzzleCell[]) =>
  Boolean(puzzle.answerKey && cells.length === puzzle.answerKey.length &&
    !incorrectLogicMarks(puzzle,cells).length &&
    derivedLogicMarks(puzzle,cells).every((value,i) => puzzle.answerKey![i] !== "yes" || value === "yes"));
