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
    expect(cageHint(3, [pair], Array(9).fill("")).explanation).toBeUndefined();
    expect(cageHint(3, [pair], ["3", ""]).prompt).toContain("No combination");
    expect(cageHint(3, [pair], ["1", "1"]).prompt).toContain("repeats");
  });
});
