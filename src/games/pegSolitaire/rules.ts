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

// Every horizontal or vertical triple has XOR zero in this repeating
// 2-by-2 basis. A finish must have the same signature as the start.
function signature(i: number) {
  const r = [1, 2, 3][Math.floor(i / 7) % 3], c = [1, 2, 3][(i % 7) % 3];
  return ((r & 1) ? c : 0) ^ ((r & 2) ? c << 2 : 0);
}
const finishClasses = new Set(pegHoles.map(signature));
const images = Array.from({ length: 8 }, (_, k) => (i: number) => {
  let r = Math.floor(i / 7), c = i % 7;
  if (k & 1) [r, c] = [c, r];
  return (k & 2 ? 6 - r : r) * 7 + (k & 4 ? 6 - c : c);
});
const distance = (i: number) => Math.abs(i % 7 - 3) + Math.abs(Math.floor(i / 7) - 3);
const ordered = jumps.map(j => ({
  ...j, flips: images.map(map => bit(map(j.from)) | bit(map(j.over)) | bit(map(j.to))),
})).sort((a, b) => distance(a.to) - distance(b.to) || distance(b.from) - distance(a.from));

export function createPegSearch() {
  const dead = new Set<bigint>();
  const winning = new Map<bigint, PegJump>();
  let endings: Map<bigint, PegJump> | undefined;
  function endgames() {
    if (endings) return endings;
    endings = new Map();
    let layer = pegHoles.map(bit);
    for (let count = 2; count <= 4; count++) {
      const next: bigint[] = [];
      for (const state of layer) for (const jump of reversePegJumps(state)) {
        const parent = togglePegJump(state, jump);
        if (endings.has(parent)) continue;
        endings.set(parent, jump);
        next.push(parent);
      }
      layer = next;
    }
    return endings;
  }

  function find(position: bigint, witness: readonly PegJump[] = [], start = position, budget = 12000, preferred?: number): PegHint {
    let known = start;
    for (const jump of witness) {
      if (known === position) return { kind: "move", jump };
      known = togglePegJump(known, jump);
    }
    const holes = pegHoles.filter(i => position & bit(i));
    if (holes.length <= 1 || !finishClasses.has(holes.reduce((v, i) => v ^ signature(i), 0))) return { kind: "dead-end" };
    if (dead.size > 48000) dead.clear();
    if (winning.size > 4096) winning.clear();
    let expanded = 0;
    const search = (variants: bigint[], count: number): PegJump | false | undefined => {
      const state = variants[0];
      if (count <= 4) return endgames().get(state) ?? false;
      const saved = winning.get(state);
      if (saved) return saved;
      const key = variants.reduce((a, b) => a < b ? a : b);
      if (dead.has(key)) return false;
      if (expanded++ >= budget) return undefined;
      const options = count === holes.length && preferred != null ?
        [...ordered].sort((a, b) => Number(b.from === preferred) - Number(a.from === preferred)) : ordered;
      for (const jump of options) {
        if ((state & jump.mask) !== jump.input) continue;
        const child = search(variants.map((v, i) => v ^ jump.flips[i]), count - 1);
        if (child === undefined) return undefined;
        if (child) {
          const { from, over, to } = jump;
          const move = { from, over, to };
          winning.set(state, move);
          return move;
        }
      }
      dead.add(key);
      return false;
    };
    const result = search(images.map(map => holes.reduce((v, i) => v | bit(map(i)), 0n)), holes.length);
    return result === undefined ? { kind: "unknown" } : result ? { kind: "move", jump: result } : { kind: "dead-end" };
  }
  return find;
}

export const findPegHint = createPegSearch();
