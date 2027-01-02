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

it("uses a dual path spanning multiple dots and respects the selected edge", () => {
  const board = makeTopology(4, 4);
  const marks = board.edges.map(() => "");
  const f = board.faces;
  for (const i of [f[0][2], f[4][2], f[8][1], f[9][0], f[5][0]]) marks[i] = "cross";
  const selected = f[0][1];
  const step = loopHint(board, 4, [], marks, selected);
  expect(step.technique).toBe("parity");
  expect(step.conclusion).toEqual({ index: selected, values: ["cross"] });
});

it("reports contradictory deductions before recommending either mark", () => {
  const board = makeTopology(3, 3);
  const marks = board.edges.map(() => "");
  marks[board.faces[0][0]] = "cross";
  const hint = loopHint(board, 3, [3], marks);
  expect(hint.prompt).toContain("conflict");
  expect(hint.conclusion).toBeUndefined();
});
