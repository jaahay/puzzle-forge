import { chooseStep, type Deduction, type Hint } from "../hint";
import { cageTuples, type ArithmeticCage } from "./rules";

const tuplesByCage = new WeakMap<ArithmeticCage, { size: number; tuples: number[][] }>();
function combinations(size: number, cage: ArithmeticCage) {
  const cached = tuplesByCage.get(cage);
  if (cached?.size === size) return cached.tuples;
  const tuples = cageTuples(size, cage);
  tuplesByCage.set(cage, { size, tuples });
  return tuples;
}

export function cageHint(size: number, cages: ArithmeticCage[], entries: string[], selected?: number, recent?: number, notes: readonly (string | undefined)[] = []): Hint {
  const digits = Array.from({ length: size }, (_, i) => i + 1);
  const row = (i: number) => Math.floor(i / size);
  const col = (i: number) => i % size;
  const at = (i: number) => "row " + (1 + row(i)) + ", column " + (1 + col(i));
  const houses = digits.flatMap(n => [
    { name: "row " + n, cells: digits.map(d => (n - 1) * size + d - 1) },
    { name: "column " + n, cells: digits.map(d => (d - 1) * size + n - 1) },
  ]);
  for (const { name, cells } of houses) {
    const repeated = cells.filter(i => entries[i] && cells.some(j => j !== i && entries[j] === entries[i]));
    if (repeated.length) return { prompt: "A digit repeats in " + name + ".", targets: repeated };
  }

  const domains = Array.from({ length: size * size }, (_, i) => new Set(entries[i] ? [+entries[i]] :
    digits.filter(d => !entries.some((value, j) => +value === d && (row(i) === row(j) || col(i) === col(j))))));
  const proofs = domains.map(() => new Set<string>());
  const steps: Deduction[] = [];
  let conflict: Hint | undefined;
  let changed = true;
  function narrow(i: number, allowed: number[], targets: number[], technique: string, prompt: string, reason: string, cost: number) {
    const values = [...domains[i]].filter(d => allowed.includes(d));
    if (!values.length) {
      conflict ??= { prompt: "Check " + at(i) + ". No digit fits the current entries.", targets };
      return;
    }
    if (values.length === domains[i].size && technique !== "entry limits") return;
    const premises = new Set(targets.flatMap(j => [...proofs[j]]));
    const explanation = reason + (values.length === 1 ? " This leaves " + values[0] + " at " + at(i) + "." :
      " At " + at(i) + ", keep only " + values.join(", ") + ".");
    steps.push({
      technique, prompt, explanation, targets, moreTargets: [i], steps: [...premises],
      difficulty: cost + premises.size, impact: domains[i].size - values.length + (values.length === 1 ? size : 0),
      conclusion: { index: i, values: values.map(String) },
    });
    proofs[i] = premises.add(explanation);
    domains[i] = new Set(values);
    changed = true;
  }

  for (const [i, domain] of domains.entries()) {
    if (domain.size === 1 && !entries[i]) narrow(i, [...domain], [i], "entry limits",
      "Compare the row and column at " + at(i) + ".",
      "Every other digit already occurs in its row or column.", 1);
  }
  const groups = cages.map(cage => ({ cage, options: combinations(size, cage) }));
  while (changed && !conflict) {
    changed = false;
    for (const group of groups) {
      const { cage } = group;
      const cells = cage.cells;
      group.options = group.options.filter(t => cells.every((i, j) => domains[i].has(t[j])));
      const name = cage.target + cage.operator + " cage at " + at(cells[0]);
      if (!group.options.length) return { prompt: "Check the " + name + ". No combination fits.", targets: cells };
      const choices = group.options.length <= 4 ? group.options.map(t => "(" + t.join(", ") + ")").join(" or ") :
        group.options.length + " possible arrangements";
      cells.forEach((i, j) => narrow(i, group.options.map(t => t[j]), cells, "cage",
        "Which digits fit the " + name + "?", "Reading the cage in board order, its arithmetic and row and column limits allow " + choices + ".", 1));
    }

    for (const { cells, name } of houses) {
      for (const d of digits) {
        const places = cells.filter(i => domains[i].has(d));
        if (!places.length) return { prompt: "Check " + name + ". There is no place for " + d + ".", targets: cells };
        if (places.length === 1) narrow(places[0], [d], cells, "hidden single", "Where can " + d + " go in " + name + "?",
          "Every other square in " + name + " rules out " + d + ".", 2);
      }
      // Hall subsets of size one through three reserve their entire digit set.
      for (let mask = 1; mask < 1 << size; mask++) {
        const subset = cells.filter((_, j) => mask & (1 << j));
        if (subset.length > 3 || subset.length >= size) continue;
        const reserved = new Set(subset.flatMap(i => [...domains[i]]));
        if (reserved.size < subset.length) return { prompt: "Too few digits remain in " + name + ". Check your entries.", targets: subset };
        if (reserved.size !== subset.length) continue;
        for (const i of cells) if (!subset.includes(i)) {
          narrow(i, digits.filter(d => !reserved.has(d)), [...subset, i], ["", "single", "pair", "triple"][subset.length],
            "Compare the highlighted squares in " + name + ".",
            "In " + name + ", " + subset.map(j => (name.startsWith("row") ? "column " + (col(j)+1) : "row " + (row(j)+1))).join(" and ") +
            " must use " + [...reserved].join(", ") + ". Those digits cannot repeat.", subset.length + 1);
        }
      }
      let sum = size * (size + 1) / 2;
      const remaining = new Set(cells);
      for (const { cage, options } of groups) {
        const inside = cage.cells.filter(i => remaining.has(i));
        if (!inside.length) continue;
        for (const d of digits) {
          if (!options.every(t => inside.some(i => t[cage.cells.indexOf(i)] === d))) continue;
          for (const i of cells) if (!inside.includes(i)) narrow(i, digits.filter(n => n !== d), [...cage.cells, i],
            "locked digit", "Compare the cage with " + name + ".",
            "Every remaining arrangement of the " + cage.target + cage.operator + " cage uses " + d + " in " + name + ".", 3);
        }
        const sums = new Set(options.map(t => inside.reduce((n, i) => n + t[cage.cells.indexOf(i)], 0)));
        if (sums.size === 1) {
          sum -= [...sums][0];
          inside.forEach(i => remaining.delete(i));
        }
      }
      if (remaining.size === 1) narrow([...remaining][0], [sum], [...new Set(groups.filter(g => g.cage.cells.some(i => cells.includes(i))).flatMap(g => g.cage.cells).concat(cells))],
        "house sum", "Add the known cage totals in " + name + ".",
        "The digits in " + name + " total " + size * (size + 1) / 2 + ". The other cage portions total " + (size * (size + 1) / 2 - sum) + ".", 3);
    }
  }
  if (conflict) return conflict;
  // Notes can suppress a redundant suggestion, never eliminate a possibility.
  const useful = steps.filter(({ conclusion }) => {
    if (!conclusion || conclusion.values.length === 1) return true;
    const note = notes[conclusion.index];
    return !note || note.length !== conclusion.values.length || !conclusion.values.every(d => note.includes(d));
  });
  const result = chooseStep(useful, selected, recent);
  return result ?? { prompt: "No further cage or row and column deduction found." };
}
