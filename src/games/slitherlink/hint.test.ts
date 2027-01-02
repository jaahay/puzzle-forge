import { describe, expect, it } from "vitest";
import { loopHint } from "./hint";
import { makeTopology } from "./rules";

describe("Slitherlink deductions", () => {
  const board = makeTopology(2, 2);
  it("distinguishes a missing deduction from a zero clue", () => {
    const marks = board.edges.map(() => "");
    expect(loopHint(board, 2, [], marks).explanation).toBeUndefined();
    expect(loopHint(board, 2, [0], marks).explanation).toContain("Exclude");
    marks[0] = "line";
    expect(loopHint(board, 2, [0], marks).prompt).toContain("conflict");
    expect(loopHint(board, 2, [], marks).explanation).toContain("dot");
    expect(marks.filter(Boolean)).toEqual(["line"]);
  });
});
