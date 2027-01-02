import { generateSlitherlink } from "./generate";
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

it("combines corner, neighbouring and diagonal constraints without an answer key", () => {
  const board = makeTopology(5, 5);
  const empty = board.edges.map(() => "");
  for (const [cells, technique] of [
    [[0], "corner"], [[6, 7], "adjacent"], [[6, 12, 18], "diagonal"],
  ] as const) {
    const clues: (number | null)[] = Array(25).fill(null);
    cells.forEach((f, i) => { clues[f] = i === 1 && cells.length === 3 ? 2 : 3; });
    const step = loopHint(board, 5, clues, empty);
    expect(step.technique).toBe(technique);
    expect(step.conclusion?.values).toEqual(["line"]);
    expect(step.steps?.length).toBeGreaterThan(0);
  }
});

it("preserves every solution edge when a partial board is extended", () => {
  const board = makeTopology(5, 5);
  const puzzle = generateSlitherlink({ puzzleId: "slitherlink", seed: "test3", width: 5, height: 5 });
  const solution = puzzle.answerKey!.map(value => value || "cross");
  const marks: string[] = solution.map((v, i) => i % 4 ? "" : v);
  for (let n = 0; n < 10; n++) {
    const step = loopHint(board, 5, puzzle.slitherlinkClues!, marks, n);
    expect(step.conclusion).toBeDefined();
    const { index, values } = step.conclusion!;
    expect(marks[index]).toBe("");
    expect(values).toEqual([solution[index]]);
    marks[index] = solution[index];
  }
});
