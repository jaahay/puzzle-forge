import { describe, expect, it, vi } from "vitest";
import type { GridGeneratedPuzzle, JigsawPiece, PuzzleCell } from "../catalog/types";
import { numberHint } from "./numberHint";
import { lineSupport, nonogramHint } from "./nonogram/hint";
import { mineHint } from "./minesweeper/hint";
import { searchHint } from "./wordSearch/hint";
import { guessHint } from "./wordGuess/hint";
import { crosswordHint } from "./crossword/hint";
import { cardHint } from "./solitaire/hint";
import { slideHint, swapHint, jigsawHint } from "./imageHint";

vi.mock("./crossword/bank", () => ({ loadLength: async () => [
  { answer: "CAT", senses: [{ clues: ["Different meaning"] }, { clues: ["Pet", "Feline"] }] },
] }));

function grid(width: number, puzzleId: GridGeneratedPuzzle["puzzleId"]): GridGeneratedPuzzle {
  const cells: PuzzleCell[] = Array.from({ length: width ** 2 }, (_, i) => ({
    row: Math.floor(i / width), column: i % width, value: "", locked: false, tone: "empty",
  }));
  return { width, height: width, puzzleId, kind: "grid", cells, seed: "a", id: "test", title: "test", createdAt: "", checksum: "" };
}

describe("visible deductions", () => {
  it("respects Sudoku boxes, diagonals, and distinct cage digits", () => {
    const b = grid(9, "sudoku");
    b.cells[0].value = b.cells[10].value = "1";
    expect(numberHint(b, b.cells).prompt).toContain("box");
    b.cells[10].value = "";
    b.cells[40].value = "1";
    b.sudokuVariation = "diagonal";
    expect(numberHint(b, b.cells).prompt).toContain("diagonal");
    b.cells[0].value = b.cells[40].value = "";
    b.sudokuVariation = "zero-killer";
    b.cages = [{ id: "a", sum: 3, cells: b.cells.slice(0, 2) }];
    expect(numberHint(b, b.cells, 0).conclusion?.values).toEqual(["1", "2"]);
  });

  it("propagates a Futoshiki chain without an answer key", () => {
    const b = grid(4, "futoshiki");
    b.inequalities = [2,1,0].map(i => ({ lesser: b.cells[i], greater: b.cells[i+1] }));
    const before = JSON.stringify(b);
    expect(numberHint(b, b.cells, 0).conclusion).toEqual({ index: 0, values: ["1"] });
    expect(JSON.stringify(b)).toBe(before);
  });

  it("finds run overlaps, forced gaps and inconsistent crossings", () => {
    expect(lineSupport(Array(5).fill(""), [3])).toEqual([3,3,2,3,3]);
    expect(lineSupport(["■","","■"], [1,1])).toEqual([2,1,2]);
    expect(lineSupport(["×",""], [2])).toBeNull();
    const b = grid(2, "nonogram");
    b.clues = { rows: [[2],[]], columns: [[],[2]] };
    expect(nonogramHint(b,b.cells).prompt).toContain("disagree");
  });

  it("uses differences between mine clues and never trusts flags", () => {
    expect(mineHint(3, [null,1,null], [true,false,false]).conclusion).toBeUndefined();
    expect(mineHint(3, [1,2,null,null,null,null], Array(6).fill(false)).conclusion).toBeUndefined();
    expect(mineHint(3, [1,2,1,null,null,null], Array(6).fill(false)).conclusion?.values).toEqual(["mine"]);
    expect(mineHint(2, [0,null], [false,true]).conclusion?.values).toEqual(["safe"]);
  });
});

describe("word assistance", () => {
  it("uses the current sense and points to a useful crossing", async () => {
    const hint = await crosswordHint({
      seed: "", width: 3, height: 3, blocks: [], numbers: [], solution: "CATXXXXXX", checksum: "",
      entries: [{ cells: [0,1,2], clue: "Pet", number: 1, direction: "across" },
        { cells: [1,4,7], clue: "Other clue", number: 2, direction: "down" }],
    }, "C.TXXXXXX", { cell: 1, direction: "across" });
    expect(hint.prompt).toContain("2 down");
    expect(hint.explanation).toContain("Feline");
  });
  it("narrows a reverse diagonal to the first square", () => {
    const hint = searchHint({ size: 3, targets: [{ word: "CAT", start: 8, end: 0 }] } as Parameters<typeof searchHint>[0], []);
    expect(hint.steps?.[0]).toContain("up and left");
    expect(hint.moreTargets).toEqual([8]);
  });
  it("warns before disclosing a sole Word Guess candidate", () => {
    const hint = guessHint({ currentCandidates: ["PEAR"], candidateCount: 1, steps: [], bestStarter: { guess: "BEAR", averageRemaining: 2, worstBucket: 3 } }, ["BEAR"]);
    expect(hint.prompt).not.toContain("PEAR");
    expect(hint.explanation).toContain("PEAR");
  });
});

const tiles = (positions: number[], width = 3) => positions.map((currentIndex, solvedIndex) => ({
  id: String(solvedIndex), solvedIndex, currentIndex, row: Math.floor(solvedIndex / width), column: solvedIndex % width,
}));

describe("move suggestions", () => {
  it("prefers uncovering a face-down card", () => {
    const card = { label: "King", code: "KS", rank: "king", suit: "spades", color: "black", faceUp: true } as const;
    const step = cardHint([{ id: "a", title: "A", role: "tableau", cards: [{ ...card, faceUp: false }, card] },
      { id: "b", title: "B", role: "tableau", cards: [] }], undefined, "draw");
    expect(step.explanation).toContain("uncovers");
  });
  it("respects selected swaps and routes only legal slides", () => {
    expect(swapHint(tiles([2,0,1]), 3, "1").moreTargets).toEqual([0,1]);
    const pieces = tiles([0,1,2,3,4,5,7,8]);
    expect(slideHint(pieces,3,3,6).moreTargets).toEqual([7]);
    expect(pieces[6].currentIndex).toBe(7);
  });
  it("skips joined jigsaw edges", () => {
    const pieces: JigsawPiece[] = tiles([0,1,2]).map(t => ({ ...t, edges: [] }));
    pieces[0].edges = ["1","2"].map(neighborPieceId => ({ boundary: false, side: "right", neighborPieceId } as JigsawPiece["edges"][number]));
    expect(jigsawHint(pieces, 3, 1, id => id === "2", new Set(), "0").moreTargets).toEqual([0,2]);
  });
});
