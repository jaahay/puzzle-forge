import { useEffect, useLayoutEffect, useMemo, useState } from "preact/hooks";
import type { PuzzleCell } from "../catalog/types";
import { isSelectedGridCell, type GridCellSelection } from "../interactions/gridRules";
import { isPuzzleModalOpen, shouldHandlePuzzleShortcut } from "../interactions/keyboardOwnership";

const gridSelectionScopeSelector = '[data-grid-selection-scope="true"]';
const numericBoardCellShortcutSelector = `${gridSelectionScopeSelector} [data-grid-cell-row][data-grid-cell-column]`;

export const getNumericGridDigits = (digitCount: number) =>
  Array.from({ length: Math.max(0, Math.floor(digitCount)) }, (_, index) => String(index + 1));

export const isNumericGridClearKey = (key: string) => key === "Backspace" || key === "Delete" || key === "0";

export const getNumericGridArrowDelta = (key: string) => {
  switch (key) {
    case "ArrowUp":
      return { row: -1, column: 0 };
    case "ArrowRight":
      return { row: 0, column: 1 };
    case "ArrowDown":
      return { row: 1, column: 0 };
    case "ArrowLeft":
      return { row: 0, column: -1 };
    default:
      return null;
  }
};

export const getNumericGridArrowTarget = (
  cells: PuzzleCell[],
  selectedCell: Pick<PuzzleCell, "row" | "column">,
  key: string,
) => {
  const arrowDelta = getNumericGridArrowDelta(key);

  if (!arrowDelta) {
    return undefined;
  }

  return cells.find(
    (cell) =>
      cell.row === selectedCell.row + arrowDelta.row &&
      cell.column === selectedCell.column + arrowDelta.column &&
      cell.tone !== "disabled",
  );
};

// Resolve the actual focused cell, not a possibly stale selection snapshot.
export const getNumericGridFocusedCell = (cells: PuzzleCell[], target: EventTarget | null) => {
  const element = target as Element | null;
  const button = element?.closest?.(numericBoardCellShortcutSelector);
  if (!button) return undefined;
  return cells.find(cell => cell.tone !== "disabled" &&
    String(cell.row) === button.getAttribute("data-grid-cell-row") &&
    String(cell.column) === button.getAttribute("data-grid-cell-column"));
};

export const getNumericGridTabStop = (cells: PuzzleCell[], selection: GridCellSelection | null) =>
  cells.find(cell => cell.tone !== "disabled" && isSelectedGridCell(selection, cell)) ??
  cells.find(cell => cell.tone !== "disabled");

const focusNumericGridCell = (cell: PuzzleCell) => {
  document.querySelector<HTMLElement>(
    `${gridSelectionScopeSelector} [data-grid-cell-row="${cell.row}"][data-grid-cell-column="${cell.column}"]`,
  )?.focus();
};

type UseNumericGridInputProps = {
  enabled: boolean;
  puzzleIdentity: string;
  digitCount: number;
  candidateMode?: boolean;
  cells: PuzzleCell[];
  selectedGridCell: GridCellSelection | null;
  onClearGridSelection: () => void;
  onCellClick: (cell: PuzzleCell) => void;
  onCellInput: (cell: PuzzleCell, value: string) => void;
};

export const useNumericGridInput = ({
  enabled,
  puzzleIdentity,
  digitCount,
  candidateMode = false,
  cells,
  selectedGridCell,
  onCellClick,
  onCellInput,
  onClearGridSelection,
}: UseNumericGridInputProps) => {
  const digits = useMemo(() => getNumericGridDigits(digitCount), [digitCount]);
  const [highlightedDigit, setHighlightedDigit] = useState("");
  const selectedCell = selectedGridCell
    ? cells.find((cell) => cell.row === selectedGridCell.row && cell.column === selectedGridCell.column)
    : undefined;
  const activeValue = selectedCell?.value || highlightedDigit;
  const canClearSelectedCell = Boolean(enabled && selectedCell && !selectedCell.locked && (selectedCell.value || selectedCell.candidates));

  const setSelectedValue = (value: string, target = selectedCell) => {
    if (!enabled || !digits.includes(value)) {
      return;
    }

    if (target && !target.locked) {
      const nextValue = candidateMode ? `?${value}` : target.value === value ? "" : value;
      setHighlightedDigit("");
      onCellInput(target, nextValue);
      return;
    }

    setHighlightedDigit((currentDigit) => (currentDigit === value ? "" : value));
  };

  const clearSelectedValue = (target = selectedCell) => {
    setHighlightedDigit("");

    if (enabled && target && !target.locked) {
      onCellInput(target, "");
    }
  };

  useEffect(() => {
    setHighlightedDigit("");
  }, [puzzleIdentity]);

  // History restoration, reset and other state transitions can change the
  // selection while board focus is retained. Never steal focus from controls.
  useLayoutEffect(() => {
    if (!enabled || typeof document === "undefined") return;
    const focused = getNumericGridFocusedCell(cells, document.activeElement);
    if (!focused) return;
    if (!selectedCell) {
      (document.activeElement as HTMLElement).blur();
    } else if (!isSelectedGridCell(selectedCell, focused)) {
      focusNumericGridCell(selectedCell);
    }
  }, [enabled, selectedCell, puzzleIdentity]);

  useEffect(() => {
    if (!enabled || typeof document === "undefined") return;

    const handleFocus = (event: FocusEvent) => {
      const focused = getNumericGridFocusedCell(cells, event.target);
      if (focused && !isSelectedGridCell(selectedGridCell, focused)) onCellClick(focused);
    };

    const clearSelectionFromOutsideClick = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest(`${gridSelectionScopeSelector}, .puzzle-workspace-display-tools`)) return;
      if (selectedCell) onClearGridSelection();
    };

    const handleNumericKeyDown = (event: KeyboardEvent) => {
      if (!shouldHandlePuzzleShortcut(event, {
        boardCellSelector: numericBoardCellShortcutSelector,
        modalOpen: isPuzzleModalOpen(),
      })) return;

      const target = getNumericGridFocusedCell(cells, event.target) ?? selectedCell;
      if (!target) return;

      if (getNumericGridArrowDelta(event.key)) {
        event.preventDefault();
        const nextCell = getNumericGridArrowTarget(cells, target, event.key);
        if (nextCell) {
          onCellClick(nextCell);
          focusNumericGridCell(nextCell);
        }
        return;
      }

      if (digits.includes(event.key)) {
        event.preventDefault();
        setSelectedValue(event.key, target);
      } else if (isNumericGridClearKey(event.key)) {
        event.preventDefault();
        clearSelectedValue(target);
      }
    };

    document.addEventListener("focusin", handleFocus);
    document.addEventListener("pointerdown", clearSelectionFromOutsideClick);
    document.addEventListener("keydown", handleNumericKeyDown);

    return () => {
      document.removeEventListener("focusin", handleFocus);
      document.removeEventListener("pointerdown", clearSelectionFromOutsideClick);
      document.removeEventListener("keydown", handleNumericKeyDown);
    };
  }, [cells, digits, enabled, candidateMode, onCellClick, onCellInput, onClearGridSelection, selectedCell, selectedGridCell]);

  return {
    digits,
    selectedCell,
    tabStop: getNumericGridTabStop(cells, selectedGridCell),
    activeValue,
    canClearSelectedCell,
    setSelectedValue,
    clearSelectedValue,
  };
};

type NumericGridDigitPadProps = {
  title: string;
  digits: string[];
  activeValue: string;
  canClearSelectedCell: boolean;
  disabled?: boolean;
  onDigit: (digit: string) => void;
  onClear: () => void;
};

export const NumericGridDigitPad = ({
  title,
  digits,
  activeValue,
  canClearSelectedCell,
  disabled = false,
  onDigit,
  onClear,
}: NumericGridDigitPadProps) => (
  <div
    class={`numeric-grid-digit-pad ${disabled ? "completion-inert" : ""}`}
    aria-disabled={disabled || undefined}
    aria-label={`${title} digit pad`}
    data-grid-selection-scope="true"
  >
    {digits.map((digit) => (
      <button
        class={activeValue === digit ? "selected-numeric-grid-digit" : ""}
        disabled={disabled}
        key={digit}
        type="button"
        aria-pressed={activeValue === digit}
        onClick={() => onDigit(digit)}
      >
        {digit}
      </button>
    ))}
    <button
      class="numeric-grid-erase-button"
      type="button"
      onClick={() => onClear()}
      disabled={disabled || !canClearSelectedCell}
      aria-label={`Erase selected ${title} cell`}
    >
      Erase
    </button>
  </div>
);
