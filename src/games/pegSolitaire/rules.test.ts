import { describe, expect, it } from "vitest";
import { generatePegSolitaire, generatePegStart } from "./generate";
import { createPegSearch, pegHoles, reversePegJumps, applyPegJump, findPegHint, isPegSolved, legalPegJumps, pegCells, pegCount, pegPosition, togglePegJump } from "./rules";

describe("Peg Solitaire", () => {
  it("uses the 33-hole English cross and the standard classic opening", () => {
    const board = generatePegSolitaire({ seed: "classic" });
    expect(board.cells).toHaveLength(49);
    expect(board.cells.filter(cell => !cell.locked)).toHaveLength(33);
    expect(board.cells[24].value).toBe("○");
    expect(pegCount(board.cells)).toBe(32);
    expect(legalPegJumps(pegPosition(board.cells))).toHaveLength(4);
  });

  it("constructs varied deterministic starts with replayable legal solutions", () => {
    const positions = new Set<bigint>();
    const counts = new Set<number>();
    for (const seed of ["classic", ...Array.from({ length: 250 }, (_, i) => `peg-${i}`)]) {
      const start = generatePegStart(seed);
      const board = generatePegSolitaire({ seed });
      expect(start).toEqual(generatePegStart(seed));
      expect(pegPosition(board.cells)).toBe(start.position);
      positions.add(start.position);
      counts.add(pegCount(board.cells));
      let cells = board.cells;
      for (const jump of start.solution) {
        expect(legalPegJumps(pegPosition(cells))).toContainEqual(jump);
        const next = applyPegJump(cells, jump.from, jump.to);
        expect(next).not.toBeNull();
        expect(pegCount(next!)).toBe(pegCount(cells) - 1);
        cells = next!;
      }
      expect(isPegSolved(cells)).toBe(true);
    }
    expect(positions.size).toBeGreaterThan(100);
    expect(counts.size).toBeGreaterThan(8);
  });

  it("rejects invalid jumps, updates all three cells, and leaves the input unchanged", () => {
    const { cells } = generatePegSolitaire({ seed: "classic" });
    const original = pegPosition(cells);
    expect(applyPegJump(cells, 10, 23)).toBeNull();
    expect(applyPegJump(cells, 10, 22)).toBeNull();
    expect(applyPegJump(cells, 24, 10)).toBeNull();
    expect(applyPegJump(cells, 0, 2)).toBeNull();
    const result = applyPegJump(cells, 10, 24)!;
    expect([result[10].value, result[17].value, result[24].value]).toEqual(["○", "○", "●"]);
    expect(result[17].ariaLabel).toContain("Empty hole");
    expect(result[24].ariaLabel).toContain("Peg");
    expect(result[24].locked).toBe(false);
    expect(pegPosition(cells)).toBe(original);
  });

  it("returns a solution-preserving hint, proves a dead end, and distinguishes budget exhaustion", () => {
    const start = generatePegStart("classic");
    expect(findPegHint(start.position, start.solution)).toEqual({ kind: "move", jump: start.solution[0] });
    const next = togglePegJump(start.position, start.solution[0]);
    expect(findPegHint(next, start.solution, start.position)).toEqual({ kind: "move", jump: start.solution[1] });
    const simple = (1n << 22n) | (1n << 23n);
    expect(findPegHint(simple).kind).toBe("move");
    const stuck = (1n << 2n) | (1n << 46n);
    expect(legalPegJumps(stuck)).toEqual([]);
    expect(findPegHint(stuck).kind).toBe("dead-end");
    const doomed = (1n << 2n) | (1n << 3n) | (1n << 46n);
    expect(legalPegJumps(doomed).length).toBeGreaterThan(0);
    expect(findPegHint(doomed).kind).toBe("dead-end");
    expect(findPegHint(start.position, [], start.position, 0).kind).toBe("unknown");
    expect(isPegSolved(pegCells(1n << 24n))).toBe(true);
  });
});

it("replays off-witness hints through cached continuations and the endgame table", () => {
  const search = createPegSearch();
  const start = generatePegStart("classic");
  let state = start.position;
  for (const jump of start.solution.slice(0, -5)) state = togglePegJump(state, jump);
  for (let left = 5; left > 0; left--) {
    const hint = search(state, [], state, left === 5 ? 12000 : 0);
    if (hint.kind !== "move") throw new Error("Expected a proven continuation");
    expect(legalPegJumps(state).some(j => j.from === hint.jump.from && j.to === hint.jump.to)).toBe(true);
    state = togglePegJump(state, hint.jump);
  }
  expect(isPegSolved(pegCells(state))).toBe(true);
});

it("never rejects a reachable position class in any arm of the cross", () => {
  const search = createPegSearch();
  for (const i of pegHoles) {
    const finish = 1n << BigInt(i);
    for (const jump of reversePegJumps(finish)) {
      const before = togglePegJump(finish, jump);
      expect(search(before).kind).toBe("move");
    }
  }
});
