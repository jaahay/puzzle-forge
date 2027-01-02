import type { GridGeneratedPuzzle, PuzzleCell } from "../../catalog/types";
import { chooseStep, type Deduction, type Hint } from "../hint";

// Each reachable (offset, run) state records only transitions that can
// finish the line. Bit 1 means empty is possible, bit 2 means filled.
export function lineSupport(line: string[], clues: number[]) {
  const runs = clues.filter(n => n > 0);
  const support = line.map(() => 0);
  const memo = new Map<number, boolean>();
  function visit(i: number, k: number): boolean {
    if (i === line.length) return k === runs.length;
    const key = i * (runs.length + 1) + k;
    if (memo.has(key)) return memo.get(key)!;
    let valid = false;
    if (line[i] !== "■" && visit(i + 1, k)) {
      support[i] |= 1;
      valid = true;
    }
    const end = i + runs[k];
    if (end <= line.length && !line.slice(i, end).includes("×") && line[end] !== "■" &&
        visit(Math.min(end + 1, line.length), k + 1)) {
      for (let j = i; j < end; j++) support[j] |= 2;
      if (end < line.length) support[end] |= 1;
      valid = true;
    }
    memo.set(key, valid);
    return valid;
  }
  return visit(0, 0) ? support : null;
}

export function nonogramHint(board: GridGeneratedPuzzle, cells: PuzzleCell[], recent?: number): Hint {
  const { width, height, clues } = board;
  const options: Deduction[] = [];
  const forced = new Map<number, number>();
  for (const vertical of [false, true]) {
    const lines = vertical ? clues?.columns : clues?.rows;
    if (!lines) continue;
    for (const [k, runs] of lines.entries()) {
      const ids = Array.from({ length: vertical ? height : width }, (_, j) => vertical ? j * width + k : k * width + j);
      const name = (vertical ? "column " : "row ") + (k + 1);
      const support = lineSupport(ids.map(i => cells[i].value), runs);
      if (!support) return { prompt: "The runs no longer fit in " + name + ". Check its marks.", targets: ids };
      for (const [j, mask] of support.entries()) {
        const i = ids[j];
        if (cells[i].value || mask === 3) continue;
        const place = name + (vertical ? ", row " : ", column ") + (j + 1);
        if (forced.has(i) && forced.get(i) !== mask) return { prompt: "The row and column disagree at " + place + ".", targets: [i] };
        forced.set(i, mask);
        const fill = mask === 2;
        options.push({ technique: fill ? "overlap" : "gap", targets: ids, moreTargets: [i], difficulty: 1, impact: support.filter(m => m !== 3).length,
          prompt: "Compare possible placements in " + name + ".",
          explanation: (fill ? "Every way to fit the runs covers " : "No run can cover ") + place +
            (fill ? ". Fill it." : ". Mark it empty."), conclusion: { index: i, values: [fill ? "■" : "×"] } });
      }
    }
  }
  return chooseStep(options, undefined, recent) ?? { prompt: "No square is forced by a single row or column." };
}
