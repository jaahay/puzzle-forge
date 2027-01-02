import type { GridGeneratedPuzzle, PuzzleCell } from "../catalog/types";
import { chooseStep, type Deduction, type Hint } from "./hint";
import { reservedDigits } from "./latin";

type Square = { row: number; column: number };

// A mask records digits already used. Equal masks have the same suffixes,
// so even a nine-square cage needs at most 512 distinct states.
function sumOptions(ids: number[], sum: number, domains: Set<number>[]) {
  const support = ids.map(() => new Set<number>());
  const memo = new Map<number, boolean>();
  function visit(k: number, used: number, left: number): boolean {
    if (k === ids.length) return left === 0;
    if (memo.has(used)) return memo.get(used)!;
    let possible = false;
    for (const d of domains[ids[k]]) {
      if (d > left || (used & (1 << d))) continue;
      if (visit(k + 1, used | (1 << d), left - d)) {
        support[k].add(d);
        possible = true;
      }
    }
    memo.set(used, possible);
    return possible;
  }
  visit(0, 0, sum);
  return support;
}

export function numberHint(board: GridGeneratedPuzzle, cells: PuzzleCell[], selected?: number, recent?: number): Hint {
  const n = board.width;
  const indices = Array.from({ length: n }, (_, i) => i);
  const index = (p: Square) => p.row * n + p.column;
  const at = (i: number) => "row " + (1 + Math.floor(i / n)) + ", column " + (1 + i % n);
  const units = indices.flatMap(k => [
    { name: "row " + (k + 1), ids: indices.map(j => k * n + j) },
    { name: "column " + (k + 1), ids: indices.map(j => j * n + k) },
  ]);
  if (board.puzzleId === "sudoku") {
    for (const k of indices) units.push({ name: "box " + (k + 1), ids: indices.map(j =>
      27 * Math.floor(k / 3) + 3 * (k % 3) + 9 * Math.floor(j / 3) + j % 3) });
    if (board.sudokuVariation === "diagonal") units.push(
      { name: "descending diagonal", ids: indices.map(j => j * (n + 1)) },
      { name: "ascending diagonal", ids: indices.map(j => (j + 1) * (n - 1)) });
  }
  const domains = cells.map(c => new Set(c.value ? [+c.value] : indices.map(i => i + 1)));
  const proofs = cells.map(() => new Set<string>());
  const options: Deduction[] = [];
  let conflict: Hint | undefined;
  let changed = true;
  function limit(i: number, keep: (d: number) => boolean, targets: number[], technique: string, prompt: string, reason: string, cost: number) {
    const values = [...domains[i]].filter(keep);
    if (values.length === domains[i].size) return;
    if (!values.length) {
      conflict ??= { targets, prompt: "Check the entries around " + at(i) + ". No digit fits." };
      return;
    }
    const chain = new Set(targets.flatMap(j => [...proofs[j]]));
    const explanation = reason + " At " + at(i) + (values.length === 1 ? " this leaves " : " keep only ") + values.join(", ") + ".";
    options.push({ technique, targets, prompt, explanation, steps: [...chain], moreTargets: [i],
      difficulty: cost + chain.size, impact: domains[i].size - values.length,
      conclusion: { index: i, values: values.map(String) } });
    domains[i] = new Set(values);
    proofs[i] = chain.add(explanation);
    changed = true;
  }
  while (changed && !conflict) {
    changed = false;
    for (const { ids, name } of units) {
      const fixed = ids.filter(i => domains[i].size === 1);
      const used = new Set(fixed.flatMap(i => [...domains[i]]));
      if (fixed.length !== used.size) return { prompt: "Check " + name + ". Two squares require the same digit.", targets: ids };
      for (const i of ids) if (!fixed.includes(i)) limit(i, d => !used.has(d), [...fixed, i], "elimination",
        "Check the digits already accounted for in " + name + ".", "Each digit occurs once in " + name + ". Rule out " + [...used].join(", ") + ".", 1);
    }
    for (const { lesser, greater } of board.inequalities ?? []) {
      const a = index(lesser), b = index(greater);
      const reason = "The digit at " + at(a) + " must be smaller than the one at " + at(b) + ".";
      limit(a, d => d < Math.max(...domains[b]), [a,b], "upper bound", "Follow the inequality at " + at(a) + ".", reason, 1);
      limit(b, d => d > Math.min(...domains[a]), [a,b], "lower bound", "Follow the inequality at " + at(b) + ".", reason, 1);
    }
    for (const cage of board.cages ?? []) {
      const ids = cage.cells.map(index);
      const allowed = sumOptions(ids, cage.sum, domains);
      ids.forEach((i, j) => limit(i, d => allowed[j].has(d), ids, "cage", "Look at the " + cage.sum + " cage at " + at(ids[0]) + ".",
        "Its digits must add to " + cage.sum + " without repeating.", 2));
    }
    for (const { ids, name } of units) {
      for (let d = 1; d <= n; d++) {
        const places = ids.filter(i => domains[i].has(d));
        if (!places.length) return { prompt: "No place remains for " + d + " in " + name + ". Check your entries.", targets: ids };
        if (places.length === 1) limit(places[0], v => v === d, ids, "hidden single", "Where can " + d + " go in " + name + "?",
          "The other squares in " + name + " all exclude " + d + ".", 2);
        else if (places.length <= 3) for (const other of units) {
          if (other.ids === ids || !places.every(i => other.ids.includes(i))) continue;
          for (const i of other.ids) if (!ids.includes(i)) limit(i, v => v !== d, [...ids, i], "intersection",
            "Compare " + name + " with " + other.name + ".", "Every possible " + d + " in " + name + " lies in " + other.name + ".", 3);
        }
      }
      for (const { subset, reserved } of reservedDigits(ids, domains)) {
        if (reserved.size < subset.length) return { prompt: "Too few digits fit in " + name + ".", targets: subset };
        if (subset.length === 1) continue;
        for (const i of ids) if (!subset.includes(i)) limit(i, d => !reserved.has(d), [...subset, i], "subset",
          "Compare the highlighted squares in " + name + ".", subset.map(at).join(" and ") + " must use " + [...reserved].join(", ") + " between them.", 3);
      }
    }
  }
  if (conflict) return conflict;
  const singles = options.filter(s => s.conclusion?.values.length === 1);
  return chooseStep(singles.length ? singles : options, selected, recent) ?? { prompt: "No further deduction found with these rules." };
}
