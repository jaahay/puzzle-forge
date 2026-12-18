import type { GridGeneratedPuzzle, PuzzleCell } from "../../catalog/types";
export const isLogicMark = (value: string) => value === "" || value === "yes" || value === "no";
export const incorrectLogicMarks = (puzzle: GridGeneratedPuzzle, cells: PuzzleCell[]) =>
  cells.flatMap((cell,i) => cell.value && cell.value !== puzzle.answerKey?.[i] ? [i] : []);

// Positive marks form equivalence classes. Infer only from explicit matches,
// never the hidden solution. If the player has contradictory matches, leave
// the board exactly as entered so the contradiction can be corrected.
export const analyzeLogicMarks = (puzzle: GridGeneratedPuzzle, cells: PuzzleCell[]) => {
  const conflict = () => ({ conflict: true, marks: cells.map(cell => cell.value) });
  const roots = Array.from({length:puzzle.width * puzzle.height}, (_,i) => i);
  const root = (i:number):number => roots[i] === i ? i : root(roots[i]);
  for (const cell of cells) if (cell.value === "yes") roots[root(cell.row)] = root(cell.column);
  const groups = new Map<number, Set<number>>();
  for (let i=0; i<roots.length; i++) {
    const r = root(i), category = Math.floor(i/puzzle.width);
    const seen = groups.get(r) ?? new Set<number>();
    if (seen.has(category)) return conflict();
    seen.add(category); groups.set(r,seen);
  }
  // Assign a time to each group using only the player's constraints. Even
  // exclusions alone can rule out every assignment. Stop at the first witness.
  const exclusions = new Map<number, Set<number>>();
  for (const r of groups.keys()) exclusions.set(r, new Set());
  for (const cell of cells) if (cell.value === "no") {
    const a = root(cell.row), b = root(cell.column);
    if (a === b) return conflict();
    exclusions.get(a)!.add(b);
    exclusions.get(b)!.add(a);
  }
  const slots = new Map<number, number>();
  const occupied = Array.from({length:puzzle.width}, () => new Set<number>());
  const order = [...groups.keys()];
  const assign = (index: number): boolean => {
    if (index === order.length) return true;
    const r = order[index], categories = [...groups.get(r)!];
    for (let t = 0; t < puzzle.width; t++) {
      if (index < puzzle.width && index !== t) continue; // time groups come first
      if (categories.some(c => occupied[t].has(c)) || [...exclusions.get(r)!].some(other => slots.get(other) === t)) continue;
      slots.set(r,t);
      categories.forEach(c => occupied[t].add(c));
      if (assign(index + 1)) return true;
      categories.forEach(c => occupied[t].delete(c));
      slots.delete(r);
    }
    return false;
  };
  if (!assign(0)) return conflict();
  const marks = cells.map(cell => {
    if (cell.value) return cell.value;
    const a = root(cell.row), b = root(cell.column);
    if (a === b) return "yes";
    const ga = groups.get(a)!, gb = groups.get(b)!;
    return exclusions.get(a)!.has(b) || [...ga].some(c => gb.has(c)) ? "no" : "";
  });
  return { conflict: false, marks };
};

export const derivedLogicMarks = (puzzle: GridGeneratedPuzzle, cells: PuzzleCell[]) =>
  analyzeLogicMarks(puzzle, cells).marks;

export const isLogicGridSolved = (puzzle: GridGeneratedPuzzle, cells: PuzzleCell[]) =>
  Boolean(puzzle.answerKey && cells.length === puzzle.answerKey.length &&
    !incorrectLogicMarks(puzzle,cells).length &&
    derivedLogicMarks(puzzle,cells).every((value,i) => puzzle.answerKey![i] !== "yes" || value === "yes"));
