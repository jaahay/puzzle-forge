import { describe, expect, it } from "vitest";
import { getBoardViewportNaturalWidth, makeBoardViewportMetrics } from "./BoardViewport";
import { expandedBoardTop, getBoardControlReserve, measurePuzzleViewportSize } from "./usePuzzleViewportSize";

describe("board viewport sizing", () => {
  it("uses the larger of the reserved inset and expanded bottom padding without double counting", () => {
    const rect = { width: 390, top: 96 };
    const room = (padding: number) => measurePuzzleViewportSize(rect, 844, 24 + 120, padding + 120).blockSize;
    expect(room(10)).toBe(604);
    expect(room(34)).toBe(594);
  });

  it("keeps board room constant across centering, safe insets and sticky header scrolling", () => {
    const room = (top: number) => measurePuzzleViewportSize({ width: 390, top }, 844, 144).blockSize;
    expect(room(expandedBoardTop(96, 0, 24, 24))).toBe(604);
    expect(room(expandedBoardTop(196, 0, 124, 24))).toBe(604);
    expect(room(expandedBoardTop(36, 60, 24, 24))).toBe(604);
  });

  it("uses measured space beyond the ordinary grid caps only in expanded play", () => {
    const size = { columns: 9, rows: 9, availableInlineSize: 1500, availableBlockSize: 900 };
    const square = { ...size, kind: "square-grid" as const };
    expect(makeBoardViewportMetrics(square).boardWidth).toBe(672);
    expect(makeBoardViewportMetrics({ ...square, isExpanded: true }).boardWidth).toBe(900);
    const nonogram = makeBoardViewportMetrics({ ...size, kind: "nonogram", isExpanded: true });
    expect(nonogram.cellSize).toBeGreaterThan(58);
    expect(nonogram.boardHeight).toBeCloseTo(900);
  });

  it("sizes Sudoku from available inline width", () => {
    const metrics = makeBoardViewportMetrics({
      kind: "square-grid",
      availableInlineSize: 328,
      columns: 9,
      rows: 9,
    });

    expect(metrics.boardWidth).toBeLessThanOrEqual(328);
    expect(metrics.boardHeight).toBe(metrics.boardWidth);
    expect(metrics.cellSize).toBeCloseTo(36.44, 2);
  });

  it("caps a wide Sudoku by the measured play height", () => {
    const metrics = makeBoardViewportMetrics({
      kind: "square-grid",
      availableInlineSize: 900,
      availableBlockSize: 420,
      columns: 9,
      rows: 9,
    });

    expect(metrics.boardWidth).toBeLessThanOrEqual(420);
    expect(metrics.boardHeight).toBeLessThanOrEqual(420);
    expect(metrics.cellSize).toBeCloseTo(46.67, 2);
  });

  it("preserves room for Calcudoku cage clues and notes on short screens", () => {
    const metrics = makeBoardViewportMetrics({
      kind: "square-grid",
      availableInlineSize: 328,
      availableBlockSize: 150,
      columns: 6,
      rows: 6,
      minimumCellSize: 44,
    });
    expect(metrics.cellSize).toBe(44);
    expect(metrics.boardWidth).toBe(264);
    expect(metrics.boardHeight).toBe(264);
  });

  it("retains the Calcudoku cell floor when horizontal scrolling is necessary", () => {
    const metrics = makeBoardViewportMetrics({
      kind: "square-grid", availableInlineSize: 240, availableBlockSize: 600,
      columns: 6, rows: 6, minimumCellSize: 44,
    });
    expect(metrics.cellSize).toBe(44);
    expect(metrics.boardWidth).toBeGreaterThan(240);
  });

  it("caps a tall Nonogram by the measured play height when useful cells still fit", () => {
    const metrics = makeBoardViewportMetrics({
      kind: "nonogram",
      availableInlineSize: 800,
      availableBlockSize: 420,
      columns: 8,
      rows: 12,
      rowClueSlots: 4,
      columnClueSlots: 4,
    });

    expect(metrics.boardHeight).toBeLessThanOrEqual(420);
    expect(metrics.cellSize).toBeGreaterThanOrEqual(20);
    expect(metrics.boardWidth).toBeLessThan(800);
  });

  it("preserves the Nonogram interaction floor when the height budget is too small", () => {
    const metrics = makeBoardViewportMetrics({
      kind: "nonogram",
      availableInlineSize: 800,
      availableBlockSize: 240,
      columns: 12,
      rows: 12,
      rowClueSlots: 5,
      columnClueSlots: 5,
    });

    expect(metrics.cellSize).toBe(20);
    expect(metrics.boardHeight).toBeGreaterThan(240);
  });

  it("reports the natural desktop width for a default Nonogram", () => {
    expect(getBoardViewportNaturalWidth({ kind: "nonogram", columns: 8, rowClueSlots: 3 })).toBe(530);
  });

  it("lets wider Nonograms expand their play column instead of capping controls at Sudoku width", () => {
    expect(getBoardViewportNaturalWidth({ kind: "nonogram", columns: 12, rowClueSlots: 5 })).toBe(794);
  });

  it("fits a default 8 by 8 Nonogram within a mobile board viewport", () => {
    const metrics = makeBoardViewportMetrics({
      kind: "nonogram",
      availableInlineSize: 328,
      columns: 8,
      rows: 8,
      rowClueSlots: 3,
      columnClueSlots: 3,
    });

    expect(metrics.boardWidth).toBeLessThanOrEqual(328);
    expect(metrics.rowClueWidth).toBe(66);
    expect(metrics.columnClueHeight).toBe(56);
    expect(metrics.cellSize).toBeGreaterThan(24);
  });

  it("fits a maximum-size 12 by 12 Nonogram when the phone viewport can preserve useful cell density", () => {
    const metrics = makeBoardViewportMetrics({
      kind: "nonogram",
      availableInlineSize: 360,
      columns: 12,
      rows: 12,
      rowClueSlots: 5,
      columnClueSlots: 5,
    });

    expect(metrics.boardWidth).toBeLessThanOrEqual(360);
    expect(metrics.columnClueHeight).toBe(88);
    expect(metrics.cellSize).toBeGreaterThanOrEqual(20);
  });

  it("uses contained horizontal scrolling instead of shrinking a large Nonogram below the interaction floor", () => {
    const metrics = makeBoardViewportMetrics({
      kind: "nonogram",
      availableInlineSize: 312,
      columns: 12,
      rows: 12,
      rowClueSlots: 5,
      columnClueSlots: 5,
    });

    expect(metrics.cellSize).toBe(20);
    expect(metrics.boardWidth).toBeGreaterThan(312);
  });

  it("keeps horizontal scrolling as the fallback for boards beyond supported mobile density", () => {
    const metrics = makeBoardViewportMetrics({
      kind: "nonogram",
      availableInlineSize: 328,
      columns: 20,
      rows: 20,
      rowClueSlots: 5,
      columnClueSlots: 5,
    });

    expect(metrics.cellSize).toBe(20);
    expect(metrics.boardWidth).toBeGreaterThan(328);
  });
});

describe("puzzle viewport measurement", () => {
  it("reserves every clue on a dense asymmetric nonogram", () => {
    const metrics = makeBoardViewportMetrics({
      kind: "nonogram", columns: 20, rows: 16, availableInlineSize: 800,
      rowClueSlots: 10, columnClueSlots: 8,
    });
    expect(metrics.boardWidth).toBeCloseTo(metrics.gridWidth + metrics.rowClueWidth);
    expect(metrics.boardHeight).toBeCloseTo(metrics.gridHeight + metrics.columnClueHeight);
    expect(metrics.rowClueWidth).toBe(178);
    expect(metrics.columnClueHeight).toBe(146);
    expect(metrics.boardWidth).toBeLessThanOrEqual(800);
  });

  it("measures remaining visible block space from the actual puzzle surface position", () => {
    expect(measurePuzzleViewportSize(
      { width: 640, top: 120 },
      900,
      24,
    )).toEqual({
      inlineSize: 640,
      blockSize: 756,
    });
  });

  it("does not create negative space when the puzzle surface begins below the viewport", () => {
    expect(measurePuzzleViewportSize(
      { width: 360, top: 920 },
      800,
      24,
    )).toEqual({
      inlineSize: 360,
      blockSize: 0,
    });
  });
});

describe("board control height reservation", () => {
  it("reserves same-column controls, not a side rail or hidden controls", () => {
    const board = { left: 0, right: 360, width: 360, height: 360 };
    expect(getBoardControlReserve(board, [
      { left: 0, right: 360, width: 360, height: 80 },
      { left: 380, right: 600, width: 220, height: 200 },
      { left: 0, right: 360, width: 360, height: 0 },
    ])).toBe(92);
    expect(getBoardControlReserve(board, [{ left: 350, right: 500, width: 150, height: 50 }])).toBe(0);
  });
});
