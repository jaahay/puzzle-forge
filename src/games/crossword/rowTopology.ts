export type CrosswordRowPattern = { mask: number; open: number; longest: number };

// Enumerate nonempty row masks from legal maximal runs, in canonical order.
export const enumerateCrosswordRowPatterns = (
  columns: number, rowLengths: readonly number[],
): CrosswordRowPattern[] => {
  const patterns: CrosswordRowPattern[] = [];
  const visit = (position: number, mask: number, open: number, longest: number) => {
    if (position >= columns) {
      if (open) patterns.push({ mask, open, longest });
      return;
    }
    visit(position + 1, mask, open, longest);
    for (const length of rowLengths) {
      if (position + length > columns) break;
      visit(position + length + 1, mask | (((1 << length) - 1) << position), open + length, Math.max(longest, length));
    }
  };
  visit(0, 0, 0, 0);
  return patterns;
};

// Sample whole rows using legal horizontal entry lengths and the unfinished
// vertical runs. Unlike block cuts, intermediate masks need not be complete
// connected crosswords; only completed masks are considered for construction.
export const createCrosswordRowMaskSampler = (
  width: number, height: number, availableLengths: ReadonlySet<number>, relaxedOpenness = false,
): ((random: () => number) => boolean[] | null) | null => {
  const columns = Math.min(width, height);
  const rows = Math.max(width, height);
  // Enumerate legal row patterns along the shorter axis. The investigated
  // 5-15 cell formats keep this finite; wider future formats can use cuts.
  if (columns < 3 || columns > 15) return null;
  const transposed = width > height;
  const lengths = [...availableLengths].filter(length => length >= 3 && length <= rows).sort((a, b) => a - b);
  const rowLengths = lengths.filter(length => length <= columns);
  if (!rowLengths.length) return null;
  const allowed = new Set(lengths);
  const full = (1 << columns) - 1;
  const patterns = enumerateCrosswordRowPatterns(columns, rowLengths);
  // For each possible current run length, find its earliest legal end.
  const earliestEnd = Array.from({ length: rows + 2 }, (_, run) =>
    lengths.find(length => length >= run) ?? Infinity);

  return random => {
    const runs = Array<number>(columns).fill(0);
    const selected: number[] = [];
    let usedColumns = 0;
    for (let row = 0; row < rows; row++) {
      const remaining = rows - row - 1;
      let mustOpen = 0;
      let mayOpen = 0;
      for (let col = 0; col < columns; col++) {
        const run = runs[col];
        if (run && !allowed.has(run)) mustOpen |= 1 << col;
        if (earliestEnd[run + 1] <= run + 1 + remaining) mayOpen |= 1 << col;
      }
      if (mustOpen & ~mayOpen) return null;
      // A soft per-row openness preference produces a variety of masks.
      // It never overrides vertical feasibility or adjacent-row connection.
      const target = Math.round(columns * (relaxedOpenness ? 0.50 + random() * 0.35 : 0.65 + random() * 0.20));
      const previous = selected.at(-1);
      let distance = Infinity;
      const best: number[] = [];
      for (const { mask, open } of patterns) {
        if ((mask & mustOpen) !== mustOpen || (mask & ~mayOpen) ||
            (previous !== undefined && !(mask & previous))) continue;
        const difference = Math.abs(open - target);
        if (difference > distance) continue;
        if (difference < distance) {
          distance = difference;
          best.length = 0;
        }
        best.push(mask);
      }
      if (!best.length) return null;
      const mask = best[Math.floor(random() * best.length)];
      selected.push(mask);
      usedColumns |= mask;
      for (let col = 0; col < columns; col++) runs[col] = mask & (1 << col) ? runs[col] + 1 : 0;
    }
    // Nonempty rows, all columns used, and legal vertical ends are assured.
    // The caller still checks global connectivity with the shared validator.
    if (usedColumns !== full) return null;
    return Array.from({ length: width * height }, (_, cell) => {
      const row = Math.floor(cell / width);
      const col = cell % width;
      return !(selected[transposed ? col : row] & (1 << (transposed ? row : col)));
    });
  };
};
