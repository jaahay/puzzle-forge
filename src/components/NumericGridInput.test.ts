import { describe, expect, it, vi } from "vitest";
import type { PuzzleCell } from "../catalog/types";
import {
  getNumericGridArrowDelta,
  getNumericGridArrowTarget,
  getNumericGridDigits,
  getNumericGridFocusedCell,
  getNumericGridTabStop,
  isNumericGridClearKey,
  NumericGridDigitPad,
} from "./NumericGridInput";

const cell = (row: number, column: number, tone: PuzzleCell["tone"] = "empty") =>
  ({
    row,
    column,
    value: "",
    locked: false,
    tone,
  }) satisfies PuzzleCell;

describe("NumericGridInput keyboard helpers", () => {
  it("maps each arrow key to one orthogonal cell movement", () => {
    expect(getNumericGridArrowDelta("ArrowUp")).toEqual({ row: -1, column: 0 });
    expect(getNumericGridArrowDelta("ArrowRight")).toEqual({ row: 0, column: 1 });
    expect(getNumericGridArrowDelta("ArrowDown")).toEqual({ row: 1, column: 0 });
    expect(getNumericGridArrowDelta("ArrowLeft")).toEqual({ row: 0, column: -1 });
  });

  it("does not treat unrelated keys as movement", () => {
    expect(getNumericGridArrowDelta("Home")).toBeNull();
    expect(getNumericGridArrowDelta("9")).toBeNull();
  });

  it("finds the adjacent enabled cell and halts at board edges", () => {
    const cells = [cell(0, 0), cell(0, 1), cell(1, 0), cell(1, 1, "disabled")];

    expect(getNumericGridArrowTarget(cells, cells[0], "ArrowRight")).toBe(cells[1]);
    expect(getNumericGridArrowTarget(cells, cells[0], "ArrowDown")).toBe(cells[2]);
    expect(getNumericGridArrowTarget(cells, cells[0], "ArrowUp")).toBeUndefined();
    expect(getNumericGridArrowTarget(cells, cells[2], "ArrowDown")).toBeUndefined();
    expect(getNumericGridArrowTarget(cells, cells[1], "ArrowDown")).toBeUndefined();
  });

  it("resolves focus from the actual board button, including its descendants", () => {
    const cells = [cell(0, 0), cell(0, 1), cell(1, 0, "disabled")];
    const target = (row: number, column: number, insideBoard = true) => ({
      closest: (selector: string) => insideBoard && selector.includes("data-grid-selection-scope") ? {
        getAttribute: (name: string) => name === "data-grid-cell-row" ? String(row) : String(column),
      } : null,
    }) as unknown as EventTarget;

    expect(getNumericGridFocusedCell(cells, target(0, 1))).toBe(cells[1]);
    expect(getNumericGridFocusedCell(cells, target(1, 0))).toBeUndefined();
    expect(getNumericGridFocusedCell(cells, target(0, 1, false))).toBeUndefined();
    expect(getNumericGridFocusedCell(cells, null)).toBeUndefined();
  });

  it("uses a single tab stop at the selected enabled cell or first enabled cell", () => {
    const cells = [cell(0, 0, "disabled"), cell(0, 1), { ...cell(1, 0), locked: true }];
    expect(getNumericGridTabStop(cells, null)).toBe(cells[1]);
    expect(getNumericGridTabStop(cells, { row: 1, column: 0 })).toBe(cells[2]);
    expect(getNumericGridTabStop(cells, { row: 0, column: 0 })).toBe(cells[1]);
    expect(getNumericGridTabStop([cells[0]], null)).toBeUndefined();
  });

  it("preserves numeric entry and clear-key helpers", () => {
    expect(getNumericGridDigits(5)).toEqual(["1", "2", "3", "4", "5"]);
    expect(isNumericGridClearKey("Backspace")).toBe(true);
    expect(isNumericGridClearKey("Delete")).toBe(true);
    expect(isNumericGridClearKey("0")).toBe(true);
    expect(isNumericGridClearKey("1")).toBe(false);
  });
});

describe("NumericGridDigitPad", () => {
  it("erases the selected cell without forwarding the activation event as a cell", () => {
    const selectedCell = { ...cell(0, 0), value: "5" };
    const onCellInput = vi.fn();
    const clearSelectedValue = (target = selectedCell) => onCellInput(target, "");
    const pad = NumericGridDigitPad({
      title: "Sudoku",
      digits: getNumericGridDigits(9),
      activeValue: selectedCell.value,
      canClearSelectedCell: true,
      onDigit: vi.fn(),
      onClear: clearSelectedValue,
    });

    const eraseButton = pad.props.children[1];
    expect(eraseButton.props.disabled).toBe(false);
    eraseButton.props.onClick(new Event("click"));
    expect(onCellInput).toHaveBeenCalledExactlyOnceWith(selectedCell, "");
  });
});
