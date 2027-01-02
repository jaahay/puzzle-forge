import type { Hint } from "../hint";
import { cageTuples, type ArithmeticCage } from "./rules";

export function cageHint(size: number, cages: ArithmeticCage[], entries: string[], selected?: number): Hint {
  const rows = Array.from({ length: size }, () => new Set<number>());
  const columns = rows.map(() => new Set<number>());
  const row = (i: number) => Math.floor(i / size);
  const column = (i: number) => i % size;
  const location = (i: number) => "row " + (1 + row(i)) + ", column " + (1 + column(i));
  for (const [i, entry] of entries.entries()) {
    if (!entry) continue;
    if (rows[row(i)].has(+entry) || columns[column(i)].has(+entry))
      return { prompt: "Check " + location(i) + ". A digit repeats in its row or column.", targets: [i] };
    rows[row(i)].add(+entry);
    columns[column(i)].add(+entry);
  }

  let best: Hint | undefined;
  for (const cage of cages) {
    const targets = cage.cells;
    const tuples = cageTuples(size, cage);
    const options = tuples.filter(tuple => targets.every((i, j) => entries[i] ? +entries[i] === tuple[j] :
      !rows[row(i)].has(tuple[j]) && !columns[column(i)].has(tuple[j])));
    const name = cage.target + cage.operator + " cage at " + location(targets[0]);
    if (!options.length) return { prompt: "Check the " + name + ". No combination fits the current entries.", targets };
    const forced = targets.filter((i, j) => !entries[i] && options.every(t => t[j] === options[0][j]));
    if (!forced.length) continue;
    const i = selected !== undefined && forced.includes(selected) ? selected : forced[0];
    const j = targets.indexOf(i);
    const digits = [...new Set(tuples.map(t => t[j]))].join(", ");
    const reason = tuples.length === options.length ? "The cage arithmetic and no-repeat rule force" :
      "Before checking entries, this square allows " + digits + ". After checking the cage against its rows and columns, only one digit fits:";
    const step = {
      prompt: "Try the " + name + ". Which digits fit its rows and columns?",
      explanation: reason + " " + options[0][j] + " at " + location(i) + ".",
      targets, moreTargets: [i],
    };
    if (!best || i === selected) best = step;
  }
  return best ?? { prompt: "I couldn’t narrow a square to one digit by checking individual cages." };
}
