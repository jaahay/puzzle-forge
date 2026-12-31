import type { ComponentChildren, JSX } from "preact";
import { useLayoutEffect, useMemo } from "preact/hooks";
import { usePuzzleViewportSize } from "./usePuzzleViewportSize";

export type BoardViewportKind = "square-grid" | "nonogram";

type BoardViewportProps = {
  kind: BoardViewportKind;
  columns: number;
  rows: number;
  minimumCellSize?: number;
  rowClueSlots?: number;
  columnClueSlots?: number;
  children: ComponentChildren;
};

export type BoardViewportMetricsInput = {
  kind: BoardViewportKind;
  availableInlineSize: number;
  availableBlockSize?: number;
  isExpanded?: boolean;
  columns: number;
  rows: number;
  minimumCellSize?: number;
  rowClueSlots?: number;
  columnClueSlots?: number;
};

export type BoardViewportMetrics = {
  cellSize: number;
  gridWidth: number;
  gridHeight: number;
  boardWidth: number;
  boardHeight: number;
  rowClueWidth: number;
  columnClueHeight: number;
};

const squareGridMaxBoardSize = 672;
const squareGridMinCellSize = 28;
const nonogramMaxCellSize = 58;
const nonogramMinCellSize = 20;
const nonogramClueSlotSize = 16;
const nonogramCluePadding = 18;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const normalizeCount = (value: number) => Math.max(1, Math.floor(Number.isFinite(value) ? value : 1));
const roundMetric = (value: number) => Math.round(value * 100) / 100;

const getClueTrackSize = (slots: number) =>
  Math.max(42, normalizeCount(slots) * nonogramClueSlotSize + nonogramCluePadding);

export const getBoardViewportNaturalWidth = ({
  kind,
  columns,
  rowClueSlots = 1,
}: Pick<BoardViewportMetricsInput, "kind" | "columns" | "rowClueSlots">) => {
  if (kind === "square-grid") return squareGridMaxBoardSize;

  const safeColumns = normalizeCount(columns);
  const rowClueWidth = getClueTrackSize(rowClueSlots);
  return roundMetric(rowClueWidth + nonogramMaxCellSize * safeColumns);
};

export const makeBoardViewportMetrics = ({
  kind,
  availableInlineSize,
  availableBlockSize = 0,
  isExpanded = false,
  minimumCellSize = squareGridMinCellSize,
  columns,
  rows,
  rowClueSlots = 1,
  columnClueSlots = 1,
}: BoardViewportMetricsInput): BoardViewportMetrics => {
  const safeColumns = normalizeCount(columns);
  const safeRows = normalizeCount(rows);
  const availableWidth = Math.max(0, availableInlineSize);
  const availableHeight = Math.max(0, availableBlockSize);

  if (kind === "square-grid") {
    const maxSize = isExpanded && availableWidth ? availableWidth : squareGridMaxBoardSize;
    const cellSize = Math.max(
      minimumCellSize,
      Math.min((availableWidth || maxSize) / safeColumns, (availableHeight || maxSize) / safeRows,
        maxSize / Math.max(safeColumns, safeRows)),
    );
    const gridWidth = roundMetric(cellSize * safeColumns);
    const gridHeight = roundMetric(cellSize * safeRows);

    return {
      cellSize: roundMetric(cellSize),
      gridWidth,
      gridHeight,
      boardWidth: gridWidth,
      boardHeight: gridHeight,
      rowClueWidth: 0,
      columnClueHeight: 0,
    };
  }

  const rowClueWidth = getClueTrackSize(rowClueSlots);
  // Vertical runs need just the line boxes and the gap next to the grid.
  const columnClueHeight = availableWidth && availableWidth <= 480
    ? normalizeCount(columnClueSlots) * nonogramClueSlotSize + 8
    : getClueTrackSize(columnClueSlots);
  const targetBoardWidth = availableWidth || rowClueWidth + nonogramMaxCellSize * safeColumns;
  const availableCellWidth = Math.max(0, targetBoardWidth - rowClueWidth);
  const availableCellHeight = availableHeight > 0
    ? Math.max(0, availableHeight - columnClueHeight)
    : Number.POSITIVE_INFINITY;
  const cellSize = clamp(
    Math.min(availableCellWidth / safeColumns, availableCellHeight / safeRows),
    nonogramMinCellSize,
    isExpanded ? Number.POSITIVE_INFINITY : nonogramMaxCellSize,
  );
  const gridWidth = roundMetric(cellSize * safeColumns);
  const gridHeight = roundMetric(cellSize * safeRows);

  return {
    cellSize: roundMetric(cellSize),
    gridWidth,
    gridHeight,
    boardWidth: roundMetric(rowClueWidth + gridWidth),
    boardHeight: roundMetric(columnClueHeight + gridHeight),
    rowClueWidth: roundMetric(rowClueWidth),
    columnClueHeight: roundMetric(columnClueHeight),
  };
};

export const BoardViewport = ({ kind, columns, rows, minimumCellSize, rowClueSlots, columnClueSlots, children }: BoardViewportProps) => {
  const {
    ref: viewportRef,
    isExpanded,
    inlineSize: availableInlineSize,
    blockSize: availableBlockSize,
  } = usePuzzleViewportSize<HTMLDivElement>();
  const safeColumns = normalizeCount(columns);
  const safeRows = normalizeCount(rows);
  const metrics = useMemo(
    () =>
      makeBoardViewportMetrics({
        kind,
        availableInlineSize,
        availableBlockSize,
        isExpanded,
        minimumCellSize,
        columns,
        rows,
        rowClueSlots,
        columnClueSlots,
      }),
    [isExpanded, availableBlockSize, availableInlineSize, columnClueSlots, columns, kind, minimumCellSize, rowClueSlots, rows],
  );
  // Sibling controls follow the fitted board. Keep the measurement column
  // independent so a previous fit never caps the next resize.
  useLayoutEffect(() => {
    if (kind !== "square-grid") return;
    const surface = viewportRef.current?.closest<HTMLElement>(".workspace-layout-play-surface");
    if (!surface) return;
    surface.style.setProperty("--numeric-board-width", `${metrics.boardWidth}px`);
    return () => { surface.style.removeProperty("--numeric-board-width"); };
  }, [kind, metrics.boardWidth, viewportRef]);

  const viewportStyle = {
    "--board-columns": String(safeColumns),
    "--board-rows": String(safeRows),
    "--board-column-gap-count": String(Math.max(0, safeColumns - 1)),
    "--board-row-gap-count": String(Math.max(0, safeRows - 1)),
    "--board-cell-size": `${metrics.cellSize}px`,
    "--board-grid-width": `${metrics.gridWidth}px`,
    "--board-grid-height": `${metrics.gridHeight}px`,
    "--board-width": `${metrics.boardWidth}px`,
    "--board-height": `${metrics.boardHeight}px`,
    "--nonogram-row-clue-width": `${metrics.rowClueWidth}px`,
    "--nonogram-column-clue-height": `${metrics.columnClueHeight}px`,
  } as JSX.CSSProperties;
  const viewportKindClass = kind === "square-grid" ? "square-grid-board-viewport" : "nonogram-board-viewport";

  return (
    <div class={`board-viewport ${viewportKindClass}`} ref={viewportRef} style={viewportStyle}>
      <div class="board-viewport-inner">{children}</div>
    </div>
  );
};
