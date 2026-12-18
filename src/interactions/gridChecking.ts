import { isLogicGridSolved } from "../games/logicGrid/rules";
import { isSlitherlinkSolved } from "../games/slitherlink/rules";
import { mineOutcome } from "../games/minesweeper/rules";
import { isPegSolved } from "../games/pegSolitaire/rules";
import type { GridGeneratedPuzzle, PuzzleCell } from "../catalog/types";
import { pluralize } from "../app/runtime";
import { scoreWordGuess, wordGuessMarkToTone } from "../games/wordGuess/feedback";
import { assessNonogramMarkFeasibility, buildNonogramCluesFromCells, isNonogramLineFeasible, sameNonogramClue, FILLED_NONOGRAM_CELL } from "../games/nonogram/solve";
import { cloneGridCell } from "./gridRules";

export type GridCheckFeedbackTone = "progress" | "success" | "error";
export type GridCheckResult = {
  cells: PuzzleCell[];
  message: string;
  feedbackTone: GridCheckFeedbackTone;
};

const makeGridCheckResult = (cells: PuzzleCell[], message: string, feedbackTone: GridCheckFeedbackTone): GridCheckResult => ({
  cells,
  message,
  feedbackTone,
});

const checkWordGuess = (currentPuzzle: GridGeneratedPuzzle, cells: PuzzleCell[]): GridCheckResult => {
  const solutionWord = currentPuzzle.answerKey?.join("") ?? "";

  if (!solutionWord) {
    return makeGridCheckResult(cells, "No checker is available for this word puzzle.", "error");
  }

  let completeGuessCount = 0;
  let solved = false;
  const nextCells = cells.map(cloneGridCell);

  for (let row = 0; row < currentPuzzle.height; row += 1) {
    const rowCells = nextCells.filter((candidate) => candidate.row === row).sort((left, right) => left.column - right.column);
    const guess = rowCells.map((candidate) => candidate.value).join("").toUpperCase();
    const hasAnyLetter = rowCells.some((candidate) => candidate.value);
    const isComplete = rowCells.every((candidate) => candidate.value);

    if (!hasAnyLetter) {
      continue;
    }

    if (!isComplete) {
      return makeGridCheckResult(nextCells, `Row ${row + 1} is incomplete.`, "progress");
    }

    // Word Guess owns dictionary validation before invoking the shared scorer.

    const marks = scoreWordGuess(solutionWord, guess);
    completeGuessCount += 1;
    solved = solved || guess === solutionWord;

    for (const rowCell of rowCells) {
      const mark = marks[rowCell.column] ?? "absent";
      rowCell.tone = wordGuessMarkToTone(mark);
      rowCell.ariaLabel = `${rowCell.value || "Empty"} Word Guess cell at row ${rowCell.row + 1}, column ${rowCell.column + 1}, ${mark}`;
    }
  }

  if (completeGuessCount === 0) {
    return makeGridCheckResult(nextCells, `Enter a complete ${currentPuzzle.width}-letter guess, then check it.`, "progress");
  }

  if (solved) {
    return makeGridCheckResult(nextCells, `Solved in ${completeGuessCount}/${currentPuzzle.height}. The word is ${solutionWord}.`, "success");
  }

  if (completeGuessCount >= currentPuzzle.height) {
    return makeGridCheckResult(nextCells, `No match in the available attempts. The word was ${solutionWord}.`, "error");
  }

  return makeGridCheckResult(nextCells, `Not solved yet. ${pluralize(currentPuzzle.height - completeGuessCount, "attempt")} remain.`, "progress");
};

export const canCheckNonogramMarksExactly = (puzzle: GridGeneratedPuzzle) =>
  puzzle.uniqueSolution === true && puzzle.answerKey?.length === puzzle.width * puzzle.height;

const checkNonogram = (currentPuzzle: GridGeneratedPuzzle, cells: PuzzleCell[]): GridCheckResult => {
  const answerKey = currentPuzzle.answerKey;
  const nextCellTone = (cell: PuzzleCell, needsAttention: boolean): PuzzleCell =>
    cell.locked || cell.tone === "disabled" ? cell : {
      ...cell,
      tone: needsAttention ? "hint" : cell.value === FILLED_NONOGRAM_CELL ? "accent" : "empty",
    };

  if (isGridPuzzleSolved(currentPuzzle, cells)) {
    return makeGridCheckResult(cells.map((cell) => nextCellTone(cell, false)), "Solved.", "success");
  }

  const isIncorrectMark = (cell: PuzzleCell) => {
    const expected = answerKey?.[cell.row * currentPuzzle.width + cell.column];
    return (cell.value === FILLED_NONOGRAM_CELL && expected === "") ||
      (cell.value === "×" && expected === FILLED_NONOGRAM_CELL);
  };

  // Only a proven unique solution makes the generated answer key authoritative
  // for identifying individual mistakes. Untouched cells are not guesses.
  if (canCheckNonogramMarksExactly(currentPuzzle)) {
    const incorrectCount = cells.filter((cell) => isIncorrectMark(cell)).length;
    const nextCells = cells.map((cell) => nextCellTone(cell, isIncorrectMark(cell)));
    if (incorrectCount > 0) {
      return makeGridCheckResult(nextCells,
        `${pluralize(incorrectCount, "mark")} ${incorrectCount === 1 ? "needs" : "need"} attention.`, "error");
    }
    return makeGridCheckResult(nextCells, "Looks good so far.", "progress");
  }

  const targetRows = currentPuzzle.clues?.rows;
  const targetColumns = currentPuzzle.clues?.columns;
  if (targetRows?.length !== currentPuzzle.height || targetColumns?.length !== currentPuzzle.width) {
    return makeGridCheckResult(cells, "No checker is available for this Nonogram.", "error");
  }

  // For open puzzles, local conflicts identify lines to revisit, not
  // necessarily which particular mark is wrong.
  const rowFeasible = Array.from({ length: currentPuzzle.height }, (_, row) =>
    isNonogramLineFeasible(
      currentPuzzle.width,
      targetRows[row] ?? [],
      cells
        .filter((cell) => cell.row === row && cell.value === FILLED_NONOGRAM_CELL)
        .map((cell) => cell.column),
      cells
        .filter((cell) => cell.row === row && cell.value === "×")
        .map((cell) => cell.column),
    ),
  );
  const columnFeasible = Array.from({ length: currentPuzzle.width }, (_, column) =>
    isNonogramLineFeasible(
      currentPuzzle.height,
      targetColumns[column] ?? [],
      cells
        .filter((cell) => cell.column === column && cell.value === FILLED_NONOGRAM_CELL)
        .map((cell) => cell.row),
      cells
        .filter((cell) => cell.column === column && cell.value === "×")
        .map((cell) => cell.row),
    ),
  );
  const incorrectRowCount = rowFeasible.filter((feasible) => !feasible).length;
  const incorrectColumnCount = columnFeasible.filter((feasible) => !feasible).length;
  const nextCells = cells.map((cell) => nextCellTone(cell,
    Boolean(cell.value) && (rowFeasible[cell.row] === false || columnFeasible[cell.column] === false),
  ));

  if (incorrectRowCount === 0 && incorrectColumnCount === 0) {
    // The generated grid is one known completion; only search when it cannot
    // witness the current marks. Other completions must remain acceptable.
    const feasibility = answerKey?.length === currentPuzzle.width * currentPuzzle.height &&
      !cells.some(isIncorrectMark) ? "possible" : assessNonogramMarkFeasibility({
        width: currentPuzzle.width,
        height: currentPuzzle.height,
        clues: { rows: targetRows, columns: targetColumns },
        cells,
      });
    if (feasibility === "impossible") {
      return makeGridCheckResult(nextCells, "No solution fits these marks.", "error");
    }
    return makeGridCheckResult(nextCells,
      feasibility === "possible" ? "Looks good so far." : "No clue conflicts found; completion not verified.", "progress");
  }

  const incorrectClueCount = incorrectRowCount + incorrectColumnCount;
  const clueErrorParts = [
    incorrectRowCount > 0 ? pluralize(incorrectRowCount, "row clue") : null,
    incorrectColumnCount > 0 ? pluralize(incorrectColumnCount, "column clue") : null,
  ].filter((part): part is string => Boolean(part));

  return makeGridCheckResult(
    nextCells,
    `${clueErrorParts.join(" and ")} ${incorrectClueCount === 1 ? "needs" : "need"} attention.`,
    "error",
  );
};

export type GridAnswerAssessment = {
  hasAnswerKey: boolean;
  filled: boolean;
  solved: boolean;
  emptyCount: number;
  incorrectCount: number;
  emptyCellIndices: number[];
  incorrectCellIndices: number[];
};

export const assessGridAnswer = (currentPuzzle: GridGeneratedPuzzle, cells: PuzzleCell[]): GridAnswerAssessment => {
  const answerKey = currentPuzzle.answerKey;

  if (!answerKey?.length) {
    return {
      hasAnswerKey: false,
      filled: false,
      solved: false,
      emptyCount: 0,
      incorrectCount: 0,
      emptyCellIndices: [],
      incorrectCellIndices: [],
    };
  }

  const emptyCellIndices: number[] = [];
  const incorrectCellIndices: number[] = [];

  for (let index = 0; index < answerKey.length; index += 1) {
    const expected = answerKey[index] ?? "";
    const actual = cells[index]?.value ?? "";

    if (expected !== "" && actual === "") {
      emptyCellIndices.push(index);
    } else if (actual !== expected) {
      incorrectCellIndices.push(index);
    }
  }

  if (cells.length > answerKey.length) {
    for (let index = answerKey.length; index < cells.length; index += 1) {
      incorrectCellIndices.push(index);
    }
  }

  const cellCountMatches = cells.length === answerKey.length;
  const emptyCount = emptyCellIndices.length;
  const incorrectCount = incorrectCellIndices.length;

  return {
    hasAnswerKey: true,
    filled: cellCountMatches && emptyCount === 0,
    solved: cellCountMatches && emptyCount === 0 && incorrectCount === 0,
    emptyCount,
    incorrectCount,
    emptyCellIndices,
    incorrectCellIndices,
  };
};

export const isGridAnswerCompleteAndCorrect = (currentPuzzle: GridGeneratedPuzzle, cells: PuzzleCell[]) =>
  assessGridAnswer(currentPuzzle, cells).solved;

export const isGridPuzzleSolved = (currentPuzzle: GridGeneratedPuzzle, cells: PuzzleCell[]) => {
  if (currentPuzzle.puzzleId === "logic-grid") return isLogicGridSolved(currentPuzzle, cells);
  if (currentPuzzle.puzzleId === "slitherlink") return isSlitherlinkSolved(currentPuzzle, cells);
  if (currentPuzzle.puzzleId === "peg-solitaire") return isPegSolved(cells);
  if (currentPuzzle.puzzleId === "minesweeper") return mineOutcome(currentPuzzle, cells) === "solved";
  if (currentPuzzle.puzzleId !== "nonogram") {
    return isGridAnswerCompleteAndCorrect(currentPuzzle, cells);
  }

  const targetRows = currentPuzzle.clues?.rows;
  const targetColumns = currentPuzzle.clues?.columns;
  if (targetRows?.length !== currentPuzzle.height || targetColumns?.length !== currentPuzzle.width) {
    return false;
  }

  const actualClues = buildNonogramCluesFromCells(cells, currentPuzzle.width, currentPuzzle.height);
  return targetRows.every((clue, row) => sameNonogramClue(actualClues.rows[row] ?? [], clue)) &&
    targetColumns.every((clue, column) => sameNonogramClue(actualClues.columns[column] ?? [], clue));
};

export const checkGridAnswer = (currentPuzzle: GridGeneratedPuzzle, cells: PuzzleCell[]): GridCheckResult => {
  if (currentPuzzle.puzzleId === "word-guess") {
    return checkWordGuess(currentPuzzle, cells);
  }

  if (currentPuzzle.puzzleId === "nonogram") {
    return checkNonogram(currentPuzzle, cells);
  }

  const answerKey = currentPuzzle.answerKey;
  const assessment = assessGridAnswer(currentPuzzle, cells);

  if (!assessment.hasAnswerKey || !answerKey?.length) {
    return makeGridCheckResult(cells, `${currentPuzzle.title} does not expose a checker yet.`, "error");
  }

  const nextCells = cells.map((cell, index): PuzzleCell => {
    if (cell.tone === "disabled" || cell.locked) {
      return cell;
    }

    const expected = answerKey[index] ?? "";
    const actual = cell.value;
    const isEmpty = actual === "";
    const isCorrect = actual === expected;

    return {
      ...cell,
      tone: currentPuzzle.puzzleId === "sudoku" || currentPuzzle.puzzleId === "futoshiki" || currentPuzzle.puzzleId === "calcudoku"
        ? (isEmpty || isCorrect ? "empty" : "hint")
        : isEmpty ? "empty" : isCorrect ? "answer" : "hint",
    };
  });

  if (currentPuzzle.puzzleId === "sudoku") {
    if (assessment.solved) {
      return makeGridCheckResult(nextCells, "Solved.", "success");
    }

    if (assessment.incorrectCount === 0) {
      return makeGridCheckResult(
        nextCells,
        `Looks good so far. ${pluralize(assessment.emptyCount, "square")} remaining.`,
        "progress",
      );
    }

    return makeGridCheckResult(
      nextCells,
      `${pluralize(assessment.incorrectCount, "entry", "entries")} ${assessment.incorrectCount === 1 ? "needs" : "need"} attention${assessment.emptyCount > 0 ? `; ${pluralize(assessment.emptyCount, "square")} empty` : ""}.`,
      "error",
    );
  }

  if (assessment.solved) {
    return makeGridCheckResult(nextCells, `Solved. ${currentPuzzle.title} is correct.`, "success");
  }

  if (currentPuzzle.puzzleId === "futoshiki" || currentPuzzle.puzzleId === "calcudoku") {
    if (assessment.incorrectCount === 0) {
      return makeGridCheckResult(
        nextCells,
        `Looks good so far. ${pluralize(assessment.emptyCount, "cell")} remaining.`,
        "progress",
      );
    }

    return makeGridCheckResult(
      nextCells,
      `${pluralize(assessment.incorrectCount, "entry", "entries")} ${assessment.incorrectCount === 1 ? "needs" : "need"} attention${assessment.emptyCount > 0 ? `; ${pluralize(assessment.emptyCount, "cell")} empty` : ""}.`,
      "error",
    );
  }

  return makeGridCheckResult(
    nextCells,
    `Not solved: ${pluralize(assessment.emptyCount, "empty cell")}, ${pluralize(assessment.incorrectCount, "incorrect cell")}.`,
    "error",
  );
};


