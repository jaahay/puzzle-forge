import { isLogicMark } from "../games/logicGrid/rules";
import { isEdgeMark } from "../games/slitherlink/rules";
import { toggleCandidate, validCalcudokuEntry } from "../games/calcudoku/rules";
import { playMineAction } from "../games/minesweeper/rules";
import { applyPegJump, isPegSolved } from "../games/pegSolitaire/rules";
import { useRef, useState } from "preact/hooks";
import type { GeneratedPuzzle, PuzzleCell, PuzzleId } from "../catalog/types";
import { checkGridAnswer, isGridPuzzleSolved, type GridCheckFeedbackTone } from "../interactions/gridChecking";
import {
  cloneGridCell,
  getCellIndex,
  getGridCell,
  getGridInputMode,
  normalizeCellInput,
  prepareGridCells,
  type GridCellSelection,
} from "../interactions/gridRules";
import {
  cloneGridHistoryState,
  commitGridHistoryState,
  makeEmptyGridHistoryState,
  makeGridHistoryEntry,
  pushGridHistoryEntry,
  redoGridHistory,
  undoGridHistory,
  type GridHistoryEntry,
  type GridHistoryState,
} from "./gridHistory";

export type GridControllerSnapshot = {
  gridCells: PuzzleCell[] | null;
  selectedGridCell: GridCellSelection | null;
  checkedClues?: number[];
  gridHistory?: GridHistoryState;
};

type GridUpdateResult = {
  cells: PuzzleCell[];
  message: string;
  feedbackTone?: GridCheckFeedbackTone;
  clearSelection?: boolean;
};

const GRID_CHECK_CELL_FEEDBACK_MS = 750;
const GRID_CHECK_MESSAGE_FEEDBACK_MS = 1600;
const usesNeutralNumericEntryTone = (puzzleId: PuzzleId) => puzzleId === "sudoku" || puzzleId === "futoshiki" || puzzleId === "calcudoku";
export const supportsGridActionHistory = (puzzleId: PuzzleId) =>
  puzzleId === "sudoku" || puzzleId === "nonogram" || puzzleId === "futoshiki" || puzzleId === "calcudoku" || puzzleId === "word-guess" || puzzleId === "peg-solitaire" || puzzleId === "slitherlink" || puzzleId === "logic-grid";

export const supportsAutomaticGridCompletion = (puzzleId: PuzzleId) =>
  puzzleId === "sudoku" || puzzleId === "nonogram" || puzzleId === "futoshiki" || puzzleId === "calcudoku" || puzzleId === "slitherlink" || puzzleId === "logic-grid";

export const usesTransientGridValidation = (puzzleId: PuzzleId) => puzzleId !== "slitherlink" && puzzleId !== "logic-grid" && supportsAutomaticGridCompletion(puzzleId);

export const clearGridValidationTone = (puzzleId: PuzzleId, cell: PuzzleCell): PuzzleCell => {
  if (cell.locked || cell.tone === "disabled") return cell;

  if (usesNeutralNumericEntryTone(puzzleId) && (cell.tone === "answer" || cell.tone === "hint")) {
    return { ...cell, tone: "empty" };
  }

  if (puzzleId === "nonogram" && cell.tone === "hint") {
    return { ...cell, tone: cell.value === "■" ? "accent" : "empty" };
  }

  return cell;
};

export const getGridEntryTone = (puzzleId: PuzzleId, value: string): PuzzleCell["tone"] =>
  usesNeutralNumericEntryTone(puzzleId) ? "empty"
    : puzzleId === "nonogram" ? (value === "■" ? "accent" : "empty")
    : value ? "answer" : "empty";

export const getGridEntryStatusMessage = (puzzleId: PuzzleId, value: string) => {
  if (puzzleId === "word-guess") return "";
  if (puzzleId === "nonogram") return value === "■"
    ? "Marked filled square."
    : value === "×" ? "Marked empty square." : "Cleared square.";
  const puzzleName = puzzleId === "sudoku" ? "Sudoku" : puzzleId === "futoshiki" ? "Futoshiki" : puzzleId === "calcudoku" ? "Calcudoku" : null;
  return puzzleName ? `${puzzleName} entry updated.` : value ? `Set cell to ${value}.` : "Cleared cell.";
};

export const useGridController = () => {
  const [checkedClues, setCheckedClues] = useState<number[]>([]);
  const [gridCells, setGridCellsState] = useState<PuzzleCell[] | null>(null);
  const gridCellsRef = useRef<PuzzleCell[] | null>(null);
  const [selectedGridCell, setSelectedGridCell] = useState<GridCellSelection | null>(null);
  const [checkFeedbackTone, setCheckFeedbackTone] = useState<GridCheckFeedbackTone | null>(null);
  const initialHistory = makeEmptyGridHistoryState();
  const [gridHistory, setGridHistoryState] = useState<GridHistoryState>(initialHistory);
  const gridHistoryRef = useRef<GridHistoryState>(initialHistory);
  const gridTransientFeedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setGridCells = (nextCells: PuzzleCell[] | null) => {
    gridCellsRef.current = nextCells;
    setGridCellsState(nextCells);
  };

  const setGridHistory = (nextHistory: GridHistoryState) => {
    gridHistoryRef.current = nextHistory;
    setGridHistoryState(nextHistory);
  };

  const clearGridHistory = () => setGridHistory(commitGridHistoryState());
  const canUndoGridNow = () => gridHistoryRef.current.undoStack.length > 0;
  const canRedoGridNow = () => gridHistoryRef.current.redoStack.length > 0;

  const clearGridTransientFeedbackTimer = () => {
    if (gridTransientFeedbackTimer.current !== null) {
      clearTimeout(gridTransientFeedbackTimer.current);
      gridTransientFeedbackTimer.current = null;
    }
  };

  const scheduleGridTransientFeedbackReset = (puzzleId: PuzzleId) => {
    if (!usesTransientGridValidation(puzzleId)) return;

    clearGridTransientFeedbackTimer();
    gridTransientFeedbackTimer.current = setTimeout(() => {
      const currentCells = gridCellsRef.current;
      if (currentCells) setGridCells(currentCells.map((cell) => clearGridValidationTone(puzzleId, cell)));

      gridTransientFeedbackTimer.current = setTimeout(() => {
        setCheckFeedbackTone(null);
        gridTransientFeedbackTimer.current = null;
      }, GRID_CHECK_MESSAGE_FEEDBACK_MS - GRID_CHECK_CELL_FEEDBACK_MS);
    }, GRID_CHECK_CELL_FEEDBACK_MS);
  };

  const clearGridInteraction = () => setSelectedGridCell(null);
  const clearCheckFeedback = () => setCheckFeedbackTone(null);

  const captureGridHistoryEntry = (puzzleId: PuzzleId): GridHistoryEntry | null => {
    const currentCells = gridCellsRef.current;
    if (!currentCells || !supportsGridActionHistory(puzzleId)) return null;

    return makeGridHistoryEntry(
      currentCells.map((cell) => clearGridValidationTone(puzzleId, cell)),
      puzzleId === "peg-solitaire" ? null : selectedGridCell,
    );
  };

  const recordGridHistoryEntry = (entry: GridHistoryEntry | null) => {
    if (!entry) return;
    setGridHistory(pushGridHistoryEntry(gridHistoryRef.current, entry));
  };

  const restoreGridHistoryEntry = (entry: GridHistoryEntry) => {
    clearGridTransientFeedbackTimer();
    setGridCells(entry.cells.map(cloneGridCell));
    setSelectedGridCell(entry.selectedGridCell ? { ...entry.selectedGridCell } : null);
    clearCheckFeedback();
  };

  const resetGrid = () => {
    clearGridTransientFeedbackTimer();
    setCheckedClues([]);
    setGridCells(null);
    clearGridInteraction();
    clearCheckFeedback();
    clearGridHistory();
  };

  const restoreGridSnapshot = ({
    gridCells: nextGridCells,
    selectedGridCell: nextSelectedGridCell,
    checkedClues: restoredClues,
    gridHistory: nextGridHistory,
  }: GridControllerSnapshot) => {
    clearGridTransientFeedbackTimer();
    setCheckedClues(restoredClues ?? []);
    setGridCells(nextGridCells?.map(cloneGridCell) ?? null);
    setSelectedGridCell(nextSelectedGridCell ? { ...nextSelectedGridCell } : null);
    clearCheckFeedback();
    setGridHistory(nextGridHistory ? cloneGridHistoryState(nextGridHistory) : makeEmptyGridHistoryState());
  };

  const prepareGeneratedGrid = (puzzle: GeneratedPuzzle) => {
    clearGridTransientFeedbackTimer();
    setCheckedClues([]);
    setGridCells(puzzle.kind === "grid" ? prepareGridCells(puzzle) : null);
    clearGridInteraction();
    clearCheckFeedback();
    clearGridHistory();
  };

  const resetCurrentGrid = (
    puzzle: GeneratedPuzzle,
    message: string,
    onStatusMessage: (message: string) => void,
  ) => {
    if (puzzle.kind !== "grid") return;

    const nextCells = prepareGridCells(puzzle);

    clearGridTransientFeedbackTimer();
    setCheckedClues([]);
    setGridCells(nextCells);
    clearGridInteraction();
    clearCheckFeedback();
    clearGridHistory();
    onStatusMessage(message);
  };

  const undoGridAction = (puzzle: GeneratedPuzzle | null, onStatusMessage: (message: string) => void) => {
    if (!puzzle || puzzle.kind !== "grid" || !supportsGridActionHistory(puzzle.puzzleId)) return;

    const currentCells = gridCellsRef.current;
    if (currentCells && supportsAutomaticGridCompletion(puzzle.puzzleId) && isGridPuzzleSolved(puzzle, currentCells)) {
      clearGridInteraction();
      onStatusMessage("Solved.");
      return;
    }

    const current = captureGridHistoryEntry(puzzle.puzzleId);
    if (!current) return;
    const transition = undoGridHistory(gridHistoryRef.current, current);
    if (!transition) return;

    setGridHistory(transition.history);
    restoreGridHistoryEntry(transition.entry);
    onStatusMessage("");
  };

  const redoGridAction = (puzzle: GeneratedPuzzle | null, onStatusMessage: (message: string) => void) => {
    if (!puzzle || puzzle.kind !== "grid" || !supportsGridActionHistory(puzzle.puzzleId)) return;

    const currentCells = gridCellsRef.current;
    if (currentCells && supportsAutomaticGridCompletion(puzzle.puzzleId) && isGridPuzzleSolved(puzzle, currentCells)) {
      clearGridInteraction();
      onStatusMessage("Solved.");
      return;
    }

    const current = captureGridHistoryEntry(puzzle.puzzleId);
    if (!current) return;
    const transition = redoGridHistory(gridHistoryRef.current, current);
    if (!transition) return;

    setGridHistory(transition.history);
    restoreGridHistoryEntry(transition.entry);
    onStatusMessage("");
  };

  const updateGridCells = (
    updater: (cells: PuzzleCell[]) => GridUpdateResult,
    onStatusMessage: (message: string) => void,
  ): GridUpdateResult | null => {
    const currentCells = gridCellsRef.current;
    if (!currentCells) return null;

    const result = updater(currentCells.map(cloneGridCell));
    setGridCells(result.cells);
    setCheckFeedbackTone(result.feedbackTone ?? null);
    if (result.clearSelection) clearGridInteraction();
    onStatusMessage(result.message);
    return result;
  };

  const handleGridCellInput = (puzzle: GeneratedPuzzle | null, cell: PuzzleCell, rawValue: string, onStatusMessage: (message: string) => void) => {
    if (!puzzle || puzzle.kind !== "grid" || cell.locked || puzzle.puzzleId === "peg-solitaire") return;

    const currentCells = gridCellsRef.current;
    if (puzzle.puzzleId === "minesweeper") {
      if (!currentCells || (rawValue !== "reveal" && rawValue !== "flag")) return;
      const next = playMineAction(puzzle, currentCells, getCellIndex(currentCells, cell), rawValue);
      if (next) { setGridCells(next); onStatusMessage(""); }
      return;
    }
    if (supportsAutomaticGridCompletion(puzzle.puzzleId) && currentCells && isGridPuzzleSolved(puzzle, currentCells)) {
      clearGridInteraction();
      onStatusMessage("Solved.");
      return;
    }

    if (puzzle.puzzleId === "slitherlink" || puzzle.puzzleId === "logic-grid") {
      if (!currentCells || !(puzzle.puzzleId === "logic-grid" ? isLogicMark(rawValue) : isEdgeMark(rawValue))) return;
      const index = getCellIndex(currentCells, cell);
      if (index < 0 || currentCells[index].value === rawValue) return;
      const entry = captureGridHistoryEntry(puzzle.puzzleId);
      const next = currentCells.map((c, i) => i === index ? { ...c, value: rawValue } : c);
      setGridCells(next);
      clearGridInteraction();
      recordGridHistoryEntry(entry);
      onStatusMessage("");
      return;
    }

    const inputMode = getGridInputMode(puzzle.puzzleId);
    const currentCell = currentCells ? getGridCell(currentCells, cell) : undefined;
    if (!currentCell || currentCell.locked) return;
    const isCalcudoku = puzzle.puzzleId === "calcudoku";
    const note = isCalcudoku && rawValue.startsWith("?") ? rawValue.slice(1) : null;
    if (isCalcudoku && !validCalcudokuEntry(puzzle.width, note ?? rawValue)) return;
    if (note !== null && (!note || currentCell.value)) return;
    if (usesTransientGridValidation(puzzle.puzzleId)) clearGridTransientFeedbackTimer();
    const nextValue = note !== null ? "" : normalizeCellInput(inputMode, rawValue);
    const candidates = note !== null ? toggleCandidate(currentCell.candidates ?? "", note) : undefined;
    const historyEntry = currentCell.value !== nextValue || (currentCell.candidates ?? "") !== (candidates ?? "")
      ? captureGridHistoryEntry(puzzle.puzzleId)
      : null;

    setSelectedGridCell({ row: cell.row, column: cell.column });
    const result = updateGridCells((cells) => {
      const editableCells = cells.map((candidate) => clearGridValidationTone(puzzle.puzzleId, candidate));
      const index = getCellIndex(editableCells, cell);
      const current = editableCells[index];

      if (!current) return { cells: editableCells, message: "Cell no longer exists." };

      editableCells[index] = {
        ...current,
        value: nextValue,
        ...(isCalcudoku ? { candidates: candidates || undefined } : {}),
        tone: getGridEntryTone(puzzle.puzzleId, nextValue),
        ariaLabel: puzzle.puzzleId === "nonogram"
          ? `${nextValue === "■" ? "Filled" : nextValue === "×" ? "Marked empty" : "Unmarked"} nonogram cell at row ${current.row + 1}, column ${current.column + 1}`
          : `${nextValue || "Empty"} cell at row ${current.row + 1}, column ${current.column + 1}`,
      };

      if (supportsAutomaticGridCompletion(puzzle.puzzleId) && isGridPuzzleSolved(puzzle, editableCells)) {
        return {
          cells: editableCells,
          message: "Solved.",
          feedbackTone: "success",
          clearSelection: true,
        };
      }

      return {
        cells: editableCells,
        message: getGridEntryStatusMessage(puzzle.puzzleId, nextValue),
      };
    }, onStatusMessage);

    if (result) recordGridHistoryEntry(historyEntry);
  };

  const handlePegSolitaireCellClick = (cell: PuzzleCell, onStatusMessage: (message: string) => void) => {
    const cells = gridCellsRef.current;
    const current = cells && getGridCell(cells, cell);
    if (!cells || !current || current.locked || isPegSolved(cells)) return;
    if (current.value === "●") {
      setSelectedGridCell(selectedGridCell?.row === current.row && selectedGridCell.column === current.column
        ? null : { row: current.row, column: current.column });
      return;
    }
    if (!selectedGridCell) return;
    const next = applyPegJump(cells, selectedGridCell.row * 7 + selectedGridCell.column, current.row * 7 + current.column);
    if (!next) return;
    const entry = makeGridHistoryEntry(cells, null);
    setGridCells(next);
    clearGridInteraction();
    recordGridHistoryEntry(entry);
    onStatusMessage("");
  };

  const selectNumericGridCell = (cell: PuzzleCell) => {
    setSelectedGridCell(current =>
      current?.row === cell.row && current.column === cell.column
        ? current : { row: cell.row, column: cell.column });
  };

  const handleGridCellClick = (puzzle: GeneratedPuzzle | null, cell: PuzzleCell, onStatusMessage: (message: string) => void) => {
    if (!puzzle || puzzle.kind !== "grid") return;

    const currentCells = gridCellsRef.current;
    if (supportsAutomaticGridCompletion(puzzle.puzzleId) && currentCells && isGridPuzzleSolved(puzzle, currentCells)) {
      clearGridInteraction();
      return;
    }

    if (getGridInputMode(puzzle.puzzleId) === "numeric") {
      selectNumericGridCell(cell);
      return;
    }
    if (puzzle.puzzleId === "peg-solitaire") handlePegSolitaireCellClick(cell, onStatusMessage);
  };

  const checkGrid = (puzzle: GeneratedPuzzle, onStatusMessage: (message: string) => void) => {
    const currentCells = gridCellsRef.current;
    if (puzzle.puzzleId === "peg-solitaire" || puzzle.puzzleId === "minesweeper" || puzzle.puzzleId === "slitherlink" || puzzle.puzzleId === "logic-grid") return; // Completion is derived from the board.
    if (!currentCells || puzzle.kind !== "grid") return;

    const result = updateGridCells((cells) => {
      const checked = checkGridAnswer(puzzle, cells);
      return {
        ...checked,
        clearSelection: supportsAutomaticGridCompletion(puzzle.puzzleId) && checked.feedbackTone === "success",
      };
    }, onStatusMessage);

    if (usesTransientGridValidation(puzzle.puzzleId) && result?.feedbackTone !== "success") {
      scheduleGridTransientFeedbackReset(puzzle.puzzleId);
    }
  };

  return {
    checkedClues, setCheckedClues,
    gridCells,
    selectedGridCell,
    gridHistory,
    checkFeedbackTone,
    canUndoGrid: gridHistory.undoStack.length > 0,
    canRedoGrid: gridHistory.redoStack.length > 0,
    canUndoGridNow,
    canRedoGridNow,
    commitGridHistory: clearGridHistory,
    resetGrid,
    restoreGridSnapshot,
    prepareGeneratedGrid,
    resetCurrentGrid,
    undoGridAction,
    redoGridAction,
    handleGridCellInput,
    handleGridCellClick,
    clearGridInteraction,
    checkGrid,
  };
};
