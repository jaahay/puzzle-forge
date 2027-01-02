import type { Hint } from "../hint";
import { neighbors } from "./rules";

// A flag is a hypothesis. Treat every covered square as unknown, including
// flags, so even a misplaced flag cannot establish that a neighbour is safe.
export function mineHint(width: number, visible: (number | null)[], flags: boolean[], focus?: number): Hint {
  const at = (i: number) => "row " + (1 + Math.floor(i / width)) + ", column " + (1 + i % width);
  const groups = visible.flatMap((n, i) => n === null ? [] : [{
    clue: i, n, ids: neighbors(i, width, visible.length / width).filter(j => visible[j] === null),
  }]).filter(g => g.ids.length);
  if (visible.every(v => v === null)) return { prompt: "Choose an unflagged square. The first reveal is safe." };
  const choices: Hint[] = [];
  function offer(ids: number[], mine: boolean, targets: number[], reason: string) {
    const i = ids.find(j => flags[j] !== mine) ?? (!mine ? ids[0] : undefined);
    if (i === undefined) return;
    choices.push({ prompt: "Count the covered neighbours around " + targets.map(at).join(" and ") + ".",
      technique: targets.length === 1 ? "count" : "intersection", targets, moreTargets: [i],
      explanation: reason + " The square at " + at(i) + (mine ? " must contain a mine." : flags[i] ? " is safe. Remove the flag." : " is safe."),
      conclusion: { index: i, values: [mine ? "mine" : "safe"] } });
  }
  for (const a of groups) {
    if (a.n === 0 || a.n === a.ids.length) offer(a.ids, a.n > 0, [a.clue],
      "There are " + a.ids.length + " covered neighbours for a clue of " + a.n + ".");
    for (const b of groups) {
      if (a.n <= b.n) continue;
      const extra = a.ids.filter(i => !b.ids.includes(i));
      if (extra.length === a.ids.length || extra.length !== a.n - b.n) continue;
      const reason = "The " + a.n + " needs " + (a.n - b.n) + " more mines than the " + b.n +
        ". Exactly that many squares touch only the larger clue, so they must all be mines.";
      offer(b.ids.filter(i => !a.ids.includes(i)), false, [a.clue, b.clue], reason + " The smaller clue’s mines are all shared.");
      offer(extra, true, [a.clue, b.clue], reason);
    }
  }
  return choices.find(s => s.moreTargets?.includes(focus ?? -1)) ?? choices[0] ??
    { prompt: "No forced move found by comparing visible clues. Flags were treated as unknown." };
}
