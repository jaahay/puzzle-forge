import type { PuzzleCell } from "../../catalog/types";

export const isPegHole = (row: number, column: number) =>
  row >= 0 && row < 7 && column >= 0 && column < 7 &&
  ((row >= 2 && row <= 4) || (column >= 2 && column <= 4));

export type PegJump = { from: number; over: number; to: number };
export const pegHoles = Array.from({ length: 49 }, (_, i) => i)
  .filter(i => isPegHole(Math.floor(i / 7), i % 7));
const bit = (i: number) => 1n << BigInt(i);
const jumps = pegHoles.flatMap(from => {
  const row = Math.floor(from / 7), column = from % 7;
  return [[0, 1], [0, -1], [1, 0], [-1, 0]].flatMap(([dr, dc]) => {
    if (!isPegHole(row + 2 * dr, column + 2 * dc)) return [];
    const over = from + dr * 7 + dc, to = from + 2 * (dr * 7 + dc);
    const input = bit(from) | bit(over), output = bit(to);
    return [{ from, over, to, input, output, mask: input | output }];
  });
});
export const pegJumps: readonly PegJump[] = jumps;
export const pegPosition = (cells: readonly PuzzleCell[]) => cells.reduce(
  (position, cell) => cell.value === "●" ? position | bit(cell.row * 7 + cell.column) : position, 0n);
export const pegCount = (cells: readonly PuzzleCell[]) => cells.filter(cell => cell.value === "●").length;
export const isPegSolved = (cells: readonly PuzzleCell[]) => pegCount(cells) === 1;
export const legalPegJumps = (position: bigint): PegJump[] =>
  jumps.filter(j => (position & j.mask) === j.input);
export const reversePegJumps = (position: bigint): PegJump[] =>
  jumps.filter(j => (position & j.mask) === j.output);
export const togglePegJump = (position: bigint, jump: PegJump) =>
  position ^ (bit(jump.from) | bit(jump.over) | bit(jump.to));

export const pegCell = (index: number, value: string): PuzzleCell => {
  const row = Math.floor(index / 7), column = index % 7;
  const playable = isPegHole(row, column);
  return {
    row, column, value: playable ? value : "", locked: !playable,
    tone: !playable ? "disabled" : value === "●" ? "given" : "empty",
    ariaLabel: `${!playable ? "Unavailable board space" : value === "●" ? "Peg" : "Empty hole"} at row ${row + 1}, column ${column + 1}`,
  };
};
export const pegCells = (position: bigint) =>
  Array.from({ length: 49 }, (_, i) => pegCell(i, position & bit(i) ? "●" : "○"));

export const applyPegJump = (cells: PuzzleCell[], from: number, to: number): PuzzleCell[] | null => {
  const position = pegPosition(cells);
  const jump = legalPegJumps(position).find(j => j.from === from && j.to === to);
  return jump ? pegCells(togglePegJump(position, jump)) : null;
};

export type PegHint = { kind: "move"; jump: PegJump } | { kind: "dead-end" } | { kind: "unknown" };

// The search budget counts distinct expanded nodes. Exhaustion is never a
// proof of impossibility. No search is performed during ordinary play.
export const findPegHint = (position: bigint, witness: readonly PegJump[] = [], start = position, budget = 12000): PegHint => {
  let knownPosition = start;
  for (const jump of witness) {
    if (knownPosition === position) return { kind: "move", jump };
    knownPosition = togglePegJump(knownPosition, jump);
  }
  const dead = new Set<bigint>();
  let expanded = 0;
  const search = (state: bigint): boolean | undefined => {
    if (state !== 0n && (state & (state - 1n)) === 0n) return true;
    if (dead.has(state)) return false;
    if (expanded++ >= budget) return undefined;
    for (const jump of jumps) {
      if ((state & jump.mask) !== jump.input) continue;
      const result = search(state ^ jump.mask);
      if (result !== false) return result;
    }
    dead.add(state);
    return false;
  };
  for (const jump of legalPegJumps(position)) {
    const result = search(togglePegJump(position, jump));
    if (result === true) return { kind: "move", jump };
    if (result === undefined) return { kind: "unknown" };
  }
  return { kind: "dead-end" };
};
