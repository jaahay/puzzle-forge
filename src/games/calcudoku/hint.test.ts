import { generateCalcudoku } from "./generate";
import { describe, expect, it } from "vitest";
import { cageHint } from "./hint";

describe("Calcudoku deductions", () => {
  const pair = { cells: [0, 1], operator: "+" as const, target: 3 };
  it("uses column entries to break the symmetry of a sum", () => {
    const entries = ["", "", "", "1", "", "", "", "", ""];
    const step = cageHint(3, [pair], entries, 1);
    expect(step.moreTargets).toEqual([1]);
    expect(step.explanation).toContain("1 at row 1, column 2");
    expect(entries[1]).toBe("");
  });
  it("does not invent a forced digit or repair conflicts", () => {
    const partial = Array(9).fill("");
    expect(cageHint(3, [pair], partial, 0).conclusion?.values).toEqual(["1", "2"]);
    expect(cageHint(3, [pair], partial, 2).conclusion).toEqual({ index: 2, values: ["3"] });
    expect(cageHint(3, [], partial).explanation).toBeUndefined();
    expect(cageHint(3, [pair], ["3", ""]).prompt).toContain("No combination");
    expect(cageHint(3, [pair], ["1", "1"]).prompt).toContain("repeats");
  });
});

it("keeps the solution possible after propagation from partial boards", () => {
  const puzzle = generateCalcudoku({ puzzleId: "calcudoku", width: 4, height: 4, difficulty: "Easy", seed: "hint" });
  const values = puzzle.cells.map((c, i) => i % 3 ? c.value : puzzle.answerKey![i]);
  const before = values.slice();
  let deductions = 0;
  values.forEach((v, i) => {
    if (v) return;
    const step = cageHint(puzzle.width, puzzle.arithmeticCages!, values, i);
    if (step.conclusion) {
      const { index, values: allowed } = step.conclusion;
      expect(allowed).toContain(puzzle.answerKey![index]);
      deductions++;
    }
  });
  expect(deductions).toBeGreaterThan(0);
  expect(values).toEqual(before);
});

it("uses notes only to avoid repeating an elimination", () => {
  const cages = [{ cells: [0, 1], operator: "+" as const, target: 3 }];
  const entries = Array(9).fill("");
  const step = cageHint(3, cages, entries, 0, undefined, ["21", "12"]);
  expect(step.conclusion).toEqual({ index: 2, values: ["3"] });
  expect(cageHint(3, cages, entries, 0, undefined, ["3"]).conclusion?.values).toEqual(["1", "2"]);
});
