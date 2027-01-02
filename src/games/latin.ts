// Any k squares confined to k digits reserve those digits for themselves.
export function* reservedDigits(cells: number[], domains: Set<number>[]) {
  const candidates = cells.filter(i => domains[i].size <= 3);
  function* visit(from: number, subset: number[], reserved: Set<number>): Generator<{ subset: number[]; reserved: Set<number> }> {
    if (subset.length && reserved.size <= subset.length) yield { subset, reserved };
    if (subset.length >= 3 || subset.length + 1 >= cells.length) return;
    for (let k = from; k < candidates.length; k++) {
      const i = candidates[k];
      const next = new Set([...reserved, ...domains[i]]);
      if (next.size <= 3) yield* visit(k + 1, [...subset, i], next);
    }
  }
  yield* visit(0, [], new Set());
}
