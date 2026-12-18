import { describe, expect, it } from "vitest";
import type { PuzzleDifficulty } from "../../catalog/types";
import { generateSlitherlink } from "./generate";
import { incorrectEdges, isSingleLoop, isSlitherlinkSolved, makeTopology, nextEdgeMark } from "./rules";
import { countLoopSolutions } from "./solve";

describe("Slitherlink", () => {
  it("counts simple loops, distinguishes ambiguous puzzles and refuses cutoff proofs", () => {
    const topology = makeTopology(2, 2);
    expect(countLoopSolutions(topology, [null,null,null,null]).count).toBe(2);
    expect(countLoopSolutions(topology, [0,0,0,0]).count).toBe(0);
    expect(countLoopSolutions(topology, [null,null,null,null], 0).exhausted).toBe(true);
    const loop = new Uint8Array(topology.edges.length);
    topology.faces[0].forEach(i => loop[i] = 1);
    expect(isSingleLoop(topology, loop)).toBe(true);
    topology.faces[3].forEach(i => loop[i] = 1);
    expect(isSingleLoop(topology, loop)).toBe(false); // corner-touching loops
    const disconnected = makeTopology(3, 1);
    const two = new Uint8Array(disconnected.edges.length);
    [...disconnected.faces[0], ...disconnected.faces[2]].forEach(i => two[i] = 1);
    expect(isSingleLoop(disconnected, two)).toBe(false);
  });

  it("generates diverse, deterministic, uniquely solvable rectangular puzzles with decreasing clue density", () => {
    for (const [width, height] of [[5,5],[7,6],[10,10]]) {
      let previous = Infinity;
      for (const difficulty of ["Easy", "Medium", "Hard", "Expert"] as PuzzleDifficulty[]) {
        const params = { puzzleId: "slitherlink" as const, seed: "test3", width, height, difficulty };
        const puzzle = generateSlitherlink(params);
        const replay = generateSlitherlink(params);
        expect(replay.checksum).toBe(puzzle.checksum);
        const topology = makeTopology(width, height);
        const proof = countLoopSolutions(topology, puzzle.slitherlinkClues!);
        expect(proof).toMatchObject({ count: 1, exhausted: false });
        const count = puzzle.slitherlinkClues!.filter(c => c !== null).length;
        expect(count).toBeLessThan(previous);
        previous = count;
        expect(puzzle.cells).toHaveLength(width*(height+1)+height*(width+1));
        expect(isSlitherlinkSolved(puzzle, puzzle.cells)).toBe(false);
        const solved = puzzle.cells.map((cell, i) => ({ ...cell, value: puzzle.answerKey![i] }));
        expect(isSlitherlinkSolved(puzzle, solved)).toBe(true);
        expect(isSlitherlinkSolved(puzzle, solved.map(c => ({ ...c, value: c.value || "cross" })))).toBe(true);
        const omitted = solved.findIndex(c => c.value === "line");
        solved[omitted].value = "cross";
        expect(isSlitherlinkSolved(puzzle, solved)).toBe(false);
        expect(incorrectEdges(puzzle, solved)).toEqual([omitted]);
      }
    }
    expect(generateSlitherlink({ puzzleId: "slitherlink", seed: "a", width: 7, height: 7 }).checksum)
      .not.toBe(generateSlitherlink({ puzzleId: "slitherlink", seed: "b", width: 7, height: 7 }).checksum);
    expect(nextEdgeMark("line","line")).toBe("");
    expect(nextEdgeMark("line","cross")).toBe("cross");
  });
});
