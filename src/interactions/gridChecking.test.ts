import { describe, expect, it } from "vitest";
import type { GridGeneratedPuzzle, PuzzleCell } from "../catalog/types";
import { assessGridAnswer, checkGridAnswer, isGridAnswerCompleteAndCorrect } from "./gridChecking";

const makeSudokuPuzzle = (): GridGeneratedPuzzle => ({
  id: "test-sudoku",
  puzzleId: "sudoku",
  title: "Sudoku",
  seed: "test-seed",
  width: 2,
  height: 2,
  checksum: "test-checksum",
  createdAt: "2026-08-18T00:00:00.000Z",
  kind: "grid",
  cells: [],
  answerKey: ["1", "2", "3", "4"],
});

const makeFutoshikiPuzzle = (): GridGeneratedPuzzle => ({
  ...makeSudokuPuzzle(),
  id: "test-futoshiki",
  puzzleId: "futoshiki",
  title: "Futoshiki",
});

const makeNonogramPuzzle = (rowClue: number[] = [2]): GridGeneratedPuzzle => ({
  ...makeSudokuPuzzle(),
  id: "test-nonogram",
  puzzleId: "nonogram",
  title: "Nonogram",
  width: 3,
  height: 1,
  cells: [],
  answerKey: ["■", "■", ""],
  clues: {
    rows: [rowClue],
    columns: [[1], [1], []],
  },
});

const makeCell = (row: number, column: number, value: string, locked = false): PuzzleCell => ({
  row,
  column,
  value,
  locked,
  tone: locked ? "given" : "empty",
  ariaLabel: `${value || "Empty"} cell at row ${row + 1}, column ${column + 1}`,
});

const solvedCells = () => [
  makeCell(0, 0, "1"),
  makeCell(0, 1, "2"),
  makeCell(1, 0, "3"),
  makeCell(1, 1, "4", true),
];


describe("Word Guess scoring after dictionary validation", () => {
  it("scores an accepted non-answer word without consulting the curated answer list", () => {
    const puzzle: GridGeneratedPuzzle = {
      ...makeSudokuPuzzle(),
      id: "test-word-guess",
      puzzleId: "word-guess",
      title: "Word Guess",
      width: 5,
      height: 6,
      answerKey: [..."CRANE"],
    };
    const cells = [..."ABBOT"].map((value, column) => makeCell(0, column, value));
    const result = checkGridAnswer(puzzle, cells);

    expect(result.feedbackTone).toBe("progress");
    expect(result.message).toBe("Not solved yet. 5 attempts remain.");
    expect(result.cells).toHaveLength(5);
    expect(result.cells.every((cell) => cell.ariaLabel?.includes("Word Guess cell"))).toBe(true);
  });
});

describe("shared answer-grid assessment", () => {
  it("distinguishes a solved board from incomplete and full-but-wrong boards", () => {
    const puzzle = makeSudokuPuzzle();
    const solved = assessGridAnswer(puzzle, solvedCells());
    const incomplete = assessGridAnswer(puzzle, [
      makeCell(0, 0, "1"),
      makeCell(0, 1, "2"),
      makeCell(1, 0, ""),
      makeCell(1, 1, "4", true),
    ]);
    const fullButWrong = assessGridAnswer(puzzle, [
      makeCell(0, 0, "1"),
      makeCell(0, 1, "9"),
      makeCell(1, 0, "3"),
      makeCell(1, 1, "4", true),
    ]);

    expect(solved).toMatchObject({
      hasAnswerKey: true,
      filled: true,
      solved: true,
      emptyCount: 0,
      incorrectCount: 0,
    });
    expect(solved.emptyCellIndices).toEqual([]);
    expect(solved.incorrectCellIndices).toEqual([]);

    expect(incomplete).toMatchObject({
      hasAnswerKey: true,
      filled: false,
      solved: false,
      emptyCount: 1,
      incorrectCount: 0,
    });
    expect(incomplete.emptyCellIndices).toEqual([2]);

    expect(fullButWrong).toMatchObject({
      hasAnswerKey: true,
      filled: true,
      solved: false,
      emptyCount: 0,
      incorrectCount: 1,
    });
    expect(fullButWrong.incorrectCellIndices).toEqual([1]);
  });

  it("reports unavailable answer truth without manufacturing diagnostics", () => {
    const assessment = assessGridAnswer({ ...makeSudokuPuzzle(), answerKey: undefined }, solvedCells());

    expect(assessment).toEqual({
      hasAnswerKey: false,
      filled: false,
      solved: false,
      emptyCount: 0,
      incorrectCount: 0,
      emptyCellIndices: [],
      incorrectCellIndices: [],
    });
  });
});

describe("Sudoku grid checking feedback", () => {
  it("marks only incorrect entered cells when mistakes exist", () => {
    const result = checkGridAnswer(makeSudokuPuzzle(), [
      makeCell(0, 0, "1"),
      makeCell(0, 1, "9"),
      makeCell(1, 0, ""),
      makeCell(1, 1, "4", true),
    ]);

    expect(result.cells.map((cell) => cell.tone)).toEqual(["empty", "hint", "empty", "given"]);
    expect(result.feedbackTone).toBe("error");
    expect(result.message).toBe("1 entry needs attention; 1 square empty.");
  });

  it("leaves correct entries neutral when the puzzle is valid but incomplete", () => {
    const result = checkGridAnswer(makeSudokuPuzzle(), [
      makeCell(0, 0, "1"),
      makeCell(0, 1, "2"),
      makeCell(1, 0, ""),
      makeCell(1, 1, "4"),
    ]);

    expect(result.cells.map((cell) => cell.tone)).toEqual(["empty", "empty", "empty", "empty"]);
    expect(result.feedbackTone).toBe("progress");
    expect(result.message).toBe("Looks good so far. 1 square remaining.");
  });

  it("keeps solved cell tones calm and delegates celebration to the board presentation", () => {
    const result = checkGridAnswer(makeSudokuPuzzle(), solvedCells());

    expect(result.cells.map((cell) => cell.tone)).toEqual(["empty", "empty", "empty", "given"]);
    expect(result.feedbackTone).toBe("success");
    expect(result.message).toBe("Solved.");
  });
});

describe("shared answer-key checking", () => {
  it("reports valid incomplete Futoshiki input as progress", () => {
    const result = checkGridAnswer(makeFutoshikiPuzzle(), [
      makeCell(0, 0, "1"),
      makeCell(0, 1, "2"),
      makeCell(1, 0, ""),
      makeCell(1, 1, "4", true),
    ]);

    expect(result.cells.map((cell) => cell.tone)).toEqual(["empty", "empty", "empty", "given"]);
    expect(result.feedbackTone).toBe("progress");
    expect(result.message).toBe("Looks good so far. 1 cell remaining.");
  });

  it("uses the same assessment semantics for a full but incorrect Futoshiki board", () => {
    const result = checkGridAnswer(makeFutoshikiPuzzle(), [
      makeCell(0, 0, "1"),
      makeCell(0, 1, "9"),
      makeCell(1, 0, "3"),
      makeCell(1, 1, "4", true),
    ]);

    expect(result.cells.map((cell) => cell.tone)).toEqual(["empty", "hint", "empty", "given"]);
    expect(result.feedbackTone).toBe("error");
    expect(result.message).toBe("1 entry needs attention.");
  });
});

describe("Nonogram grid checking feedback", () => {
  const makeCrossPuzzle = (uniqueSolution: boolean): GridGeneratedPuzzle => ({
    ...makeNonogramPuzzle(),
    width: 3,
    height: 3,
    uniqueSolution,
    answerKey: ["", "", "■", "", "", "■", "■", "■", "■"],
    clues: { rows: [[1], [1], [3]], columns: [[1], [1], [3]] },
  });

  const crossCells = (marks: Record<number, string>) =>
    Array.from({ length: 9 }, (_, index) => makeCell(Math.floor(index / 3), index % 3, marks[index] ?? ""));

  it("finds incorrect filled and empty marks without blaming correct marks", () => {
    const puzzle = makeCrossPuzzle(true);
    const result = checkGridAnswer(puzzle, crossCells({ 0: "■", 2: "×", 8: "■" }));
    expect(result.feedbackTone).toBe("error");
    expect(result.message).toBe("2 marks need attention.");
    expect(result.cells.map((cell) => cell.tone)).toEqual([
      "hint", "empty", "hint", "empty", "empty", "empty", "empty", "empty", "accent",
    ]);
    expect(result.cells.map((cell) => cell.value)).toEqual(crossCells({ 0: "■", 2: "×", 8: "■" }).map((cell) => cell.value));

    const locallyFeasibleMistake = checkGridAnswer(puzzle, crossCells({ 0: "■" }));
    expect(locallyFeasibleMistake.feedbackTone).toBe("error");
    expect(locallyFeasibleMistake.message).toBe("1 mark needs attention.");
  });

  it("leaves correct marks and untouched squares alone on a unique but incomplete board", () => {
    const result = checkGridAnswer(makeCrossPuzzle(true), crossCells({ 0: "×", 2: "■" }));
    expect(result.feedbackTone).toBe("progress");
    expect(result.message).toBe("Looks good so far.");
    expect(result.cells.map((cell) => cell.tone)).toEqual([
      "empty", "empty", "accent", "empty", "empty", "empty", "empty", "empty", "empty",
    ]);
  });

  it("accepts completion without requiring crosses on all unfilled squares", () => {
    const result = checkGridAnswer(makeCrossPuzzle(true), crossCells({ 2: "■", 5: "■", 6: "■", 7: "■", 8: "■" }));
    expect(result.feedbackTone).toBe("success");
  });

  it("detects a globally impossible open board even if every individual line is feasible", () => {
    const result = checkGridAnswer(makeCrossPuzzle(false), crossCells({ 0: "■" }));
    expect(result.feedbackTone).toBe("error");
    expect(result.message).toBe("No solution fits these marks.");
    expect(result.cells[0].tone).toBe("accent");
  });

  it("accepts progress and completion toward a different valid answer in open mode", () => {
    const puzzle: GridGeneratedPuzzle = {
      ...makeNonogramPuzzle(),
      width: 2,
      height: 2,
      uniqueSolution: false,
      answerKey: ["■", "", "", "■"],
      clues: { rows: [[1], [1]], columns: [[1], [1]] },
    };
    const partial = [makeCell(0, 0, "×"), makeCell(0, 1, "■"), makeCell(1, 0, ""), makeCell(1, 1, "")];
    const result = checkGridAnswer(puzzle, partial);
    expect(result.feedbackTone).toBe("progress");
    expect(result.cells.map((cell) => cell.tone)).toEqual(["empty", "accent", "empty", "empty"]);
    expect(checkGridAnswer(puzzle, [
      ...partial.slice(0, 2), makeCell(1, 0, "■"), makeCell(1, 1, ""),
    ]).feedbackTone).toBe("success");
  });

  it("treats a feasible partial board as progress without decorating it as wrong", () => {
    const result = checkGridAnswer(makeNonogramPuzzle(), [
      makeCell(0, 0, "■"),
      makeCell(0, 1, ""),
      makeCell(0, 2, ""),
    ]);

    expect(result.cells.map((cell) => cell.tone)).toEqual(["accent", "empty", "empty"]);
    expect(result.feedbackTone).toBe("progress");
    expect(result.message).toBe("Looks good so far.");
  });

  it("honors known-empty marks and highlights impossible clue lines", () => {
    const impossible = checkGridAnswer(makeNonogramPuzzle(), [
      makeCell(0, 0, "×"),
      makeCell(0, 1, "×"),
      makeCell(0, 2, "×"),
    ]);
    expect(impossible.feedbackTone).toBe("error");
    expect(impossible.message).toContain("row clue");
    expect(impossible.cells.map((cell) => cell.tone)).toEqual(["hint", "hint", "hint"]);

    const possible = checkGridAnswer(makeNonogramPuzzle(), [
      makeCell(0, 0, "■"),
      makeCell(0, 1, ""),
      makeCell(0, 2, "×"),
    ]);
    expect(possible.feedbackTone).toBe("progress");
    expect(possible.cells.map((cell) => cell.tone)).toEqual(["accent", "empty", "empty"]);
  });

  it("marks filled cells that participate in impossible clue lines", () => {
    const puzzle = makeNonogramPuzzle([1]);
    const result = checkGridAnswer(puzzle, [
      makeCell(0, 0, "■"),
      makeCell(0, 1, "■"),
      makeCell(0, 2, ""),
    ]);

    expect(result.cells.map((cell) => cell.tone)).toEqual(["hint", "hint", "empty"]);
    expect(result.feedbackTone).toBe("error");
    expect(result.message).toBe("1 row clue needs attention.");
  });
});

describe("automatic Sudoku completion detection", () => {
  it("recognizes only a fully filled correct answer", () => {
    const puzzle = makeSudokuPuzzle();

    expect(isGridAnswerCompleteAndCorrect(puzzle, solvedCells())).toBe(true);

    expect(isGridAnswerCompleteAndCorrect(puzzle, [
      makeCell(0, 0, "1"),
      makeCell(0, 1, "2"),
      makeCell(1, 0, ""),
      makeCell(1, 1, "4", true),
    ])).toBe(false);

    expect(isGridAnswerCompleteAndCorrect(puzzle, [
      makeCell(0, 0, "1"),
      makeCell(0, 1, "9"),
      makeCell(1, 0, "3"),
      makeCell(1, 1, "4", true),
    ])).toBe(false);
  });
});
