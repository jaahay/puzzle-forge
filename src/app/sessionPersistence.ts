import { isLogicMark } from "../games/logicGrid/rules";
import { isEdgeMark } from "../games/slitherlink/rules";
import { isValidMineProgress } from "../games/minesweeper/rules";
import { pegCell, pegCount } from "../games/pegSolitaire/rules";
import { isCrosswordHistory, restoreCrosswordProgress, type CrosswordHistory } from "../games/crossword/progress";
import { restoreWordSearchProgress } from "../games/wordSearch/progress";
import { validCalcudokuEntry } from "../games/calcudoku/rules";
import type { GeneratedPuzzle, GridGeneratedPuzzle, ImageTileGeneratedPuzzle, PuzzleCell, PuzzleId } from "../catalog/types";
import {
  cloneImageTileActionRuntime,
  imageTileHistoryLimit,
  makeEmptyImageTileHistoryState,
  type ImageTileActionRuntime,
  type ImageTileActionState,
} from "../games/imageTiles/history";
import { hasUniqueTilePositions } from "../games/imageTiles/state";
import type { CardSelection } from "../interactions/cardRules";
import { prepareGridCells, type GridCellSelection } from "../interactions/gridRules";
import {
  buildPersistedCardStack,
  buildPersistedSolitaireHistory,
  cloneCardStack,
  clonePersistedCardStack,
  isPersistedCardStack,
  isValidCardSelectionForStacks,
  restorePersistedCardStacks,
  restorePersistedSolitaireHistory,
  trimPersistedSolitaireHistory,
  type PersistedCardStack,
  type PersistedSolitaireHistoryEntry,
} from "./cardPersistence";
import { cloneGridHistoryState, gridHistoryLimit, type GridHistoryEntry } from "./gridHistory";
import { decodeGenerationId, makePuzzleResourceKey, type PuzzleResourceIdentity, type PuzzleResourceKey } from "./puzzleResourceIdentity";
import { puzzleIds } from "./sessionConstants";
import type { PuzzleSession, SolitaireStats } from "./session";
import {
  hasPersistedJigsawCurrent,
  normalizePersistedJigsawRuntime,
  buildPersistedJigsawRuntime,
  restorePersistedJigsawRuntime,
  type PersistedJigsawRuntime,
} from "../games/jigsaw/persistence";

const persistenceMetadataStorageKey = "puzzle-forge.sessions";
const persistenceSessionStorageKeyPrefix = "puzzle-forge.session.";
const puzzleCellTones = ["given", "empty", "accent", "answer", "hint", "disabled"] as const satisfies readonly PuzzleCell["tone"][];

export type PersistedCardProgress = {
  kind: "cards";
  stacks: PersistedCardStack[];
  selectedCard: CardSelection | null;
  stats: SolitaireStats;
  undoStack: PersistedSolitaireHistoryEntry[];
  redoStack: PersistedSolitaireHistoryEntry[];
};

export type PersistedCompactImageTileEntry = {
  positions: number[];
  emptyIndex?: number;
  moveCount: number;
};

export type PersistedCompactImageTileHistory = {
  undo: PersistedCompactImageTileEntry[];
  redo: PersistedCompactImageTileEntry[];
};

export type PersistedTileProgress = {
  kind: "tiles";
  tileOrder: Array<{ id: string; currentIndex: number }>;
  selectedTileId: string | null;
  imageTileMoveCount?: number;
  imageTileHistory?: PersistedCompactImageTileHistory;
};

export type PersistedJigsawProgress = {
  kind: "jigsaw";
  runtime: PersistedJigsawRuntime;
};

export type PersistedCompactGridHistoryEntry = {
  values: string[];
  selectedCellIndex: number | null;
};

export type PersistedCompactGridHistory = {
  undo: PersistedCompactGridHistoryEntry[];
  redo: PersistedCompactGridHistoryEntry[];
};

export type PersistedGridProgress = {
  kind: "grid";
  cells: PuzzleCell[];
  checkedClues?: number[];
  selectedCell: GridCellSelection | null;
  history?: PersistedCompactGridHistory;
};

export type PersistedPuzzleProgress =
  PersistedCardProgress | PersistedTileProgress | PersistedJigsawProgress | PersistedGridProgress | { kind: "word-search"; found: readonly string[] } | { kind: "crossword"; letters: string; history?: CrosswordHistory };

export type PersistedPuzzleSession = {
  puzzleId: PuzzleId;
  generationId: string;
  baselineChecksum: string;
  progress: PersistedPuzzleProgress;
  updatedAt: string;
  completedAt?: string;
};

export type PersistedPuzzleSessionCache = Partial<Record<PuzzleResourceKey, PersistedPuzzleSession>>;
export type RuntimePuzzleSessionCache = Partial<Record<PuzzleResourceKey, PuzzleSession>>;

export type RuntimePuzzleSessions = {
  activeResourceKey: PuzzleResourceKey;
  sessions: RuntimePuzzleSessionCache;
};

export type PersistedPuzzleSessions = {
  activeResourceKey: PuzzleResourceKey;
  sessions: PersistedPuzzleSessionCache;
};

type PersistedPuzzleSessionMetadata = {
  activeResourceKey: string;
  savedResourceKeys: string[];
  updatedAt: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isNonNegativeInteger = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;
const isPuzzleId = (value: unknown): value is PuzzleId => typeof value === "string" && puzzleIds.includes(value as PuzzleId);
const isPuzzleCellTone = (value: unknown): value is PuzzleCell["tone"] =>
  typeof value === "string" && puzzleCellTones.includes(value as PuzzleCell["tone"]);
const isSolitaireStats = (value: unknown): value is SolitaireStats =>
  isRecord(value) &&
  isNonNegativeInteger(value.moveCount) &&
  isNonNegativeInteger(value.drawCount) &&
  isNonNegativeInteger(value.recycleCount) &&
  isNonNegativeInteger(value.autoMoveCount);
const isCardSelection = (value: unknown): value is CardSelection | null =>
  value === null || (isRecord(value) && typeof value.stackId === "string" && isNonNegativeInteger(value.cardIndex));
const isGridCellSelection = (value: unknown): value is GridCellSelection | null =>
  value === null || (isRecord(value) && isNonNegativeInteger(value.row) && isNonNegativeInteger(value.column));
const isPuzzleCell = (value: unknown): value is PuzzleCell =>
  isRecord(value) &&
  isNonNegativeInteger(value.row) &&
  isNonNegativeInteger(value.column) &&
  typeof value.value === "string" &&
  typeof value.locked === "boolean" &&
  isPuzzleCellTone(value.tone) &&
  (value.candidates === undefined || typeof value.candidates === "string") &&
  (value.ariaLabel === undefined || typeof value.ariaLabel === "string");
const isPersistedTileOrderEntry = (value: unknown): value is PersistedTileProgress["tileOrder"][number] =>
  isRecord(value) && typeof value.id === "string" && isNonNegativeInteger(value.currentIndex);

const isCompactImageTileEntry = (value: unknown): value is PersistedCompactImageTileEntry =>
  isRecord(value) &&
  Array.isArray(value.positions) && value.positions.every(isNonNegativeInteger) &&
  isNonNegativeInteger(value.moveCount) &&
  (value.emptyIndex === undefined || isNonNegativeInteger(value.emptyIndex));

const isCompactImageTileHistory = (value: unknown): value is PersistedCompactImageTileHistory =>
  isRecord(value) &&
  Array.isArray(value.undo) && value.undo.length <= imageTileHistoryLimit && value.undo.every(isCompactImageTileEntry) &&
  Array.isArray(value.redo) && value.redo.length <= imageTileHistoryLimit && value.redo.every(isCompactImageTileEntry);

const buildCompactImageTileHistoryEntry = (state: ImageTileActionState): PersistedCompactImageTileEntry => ({
  positions: state.tiles.map((tile) => tile.currentIndex),
  ...(state.emptyIndex === undefined ? {} : { emptyIndex: state.emptyIndex }),
  moveCount: state.moveCount,
});

const cloneCompactImageTileHistory = (history: PersistedCompactImageTileHistory): PersistedCompactImageTileHistory => ({
  undo: history.undo.map((entry) => ({ ...entry, positions: [...entry.positions] })),
  redo: history.redo.map((entry) => ({ ...entry, positions: [...entry.positions] })),
});

const restoreCompactImageTileEntry = (
  puzzle: ImageTileGeneratedPuzzle,
  entry: PersistedCompactImageTileEntry,
): ImageTileActionState | null => {
  if (entry.positions.length !== puzzle.tiles.length) return null;
  const tiles = puzzle.tiles.map((tile, index) => ({ ...tile, currentIndex: entry.positions[index] }));
  const boardCellCount = puzzle.width * puzzle.height;
  if (!hasUniqueTilePositions(tiles, boardCellCount)) return null;

  if (puzzle.puzzleId === "sliding-puzzle") {
    const gap = entry.emptyIndex;
    if (gap === undefined || gap >= boardCellCount || tiles.some((tile) => tile.currentIndex === gap)) return null;
    return { tiles, emptyIndex: gap, moveCount: entry.moveCount };
  }
  return entry.emptyIndex === undefined && tiles.length === boardCellCount
    ? { tiles, moveCount: entry.moveCount }
    : null;
};

const restoreCompactImageTileHistory = (
  puzzle: ImageTileGeneratedPuzzle,
  value: unknown,
) => {
  const empty = makeEmptyImageTileHistoryState();
  if (!isCompactImageTileHistory(value)) return empty;
  const undo = value.undo.map((entry) => restoreCompactImageTileEntry(puzzle, entry));
  const redo = value.redo.map((entry) => restoreCompactImageTileEntry(puzzle, entry));
  if (undo.some((entry) => entry === null) || redo.some((entry) => entry === null)) return empty;
  return { undoStack: undo as ImageTileActionState[], redoStack: redo as ImageTileActionState[] };
};
const isPersistedSolitaireHistoryEntry = (value: unknown): value is PersistedSolitaireHistoryEntry =>
  isRecord(value) &&
  Array.isArray(value.cardStacks) &&
  value.cardStacks.every(isPersistedCardStack) &&
  isCardSelection(value.selectedCard) &&
  isSolitaireStats(value.solitaireStats);
const isPersistedCompactGridHistoryEntry = (value: unknown): value is PersistedCompactGridHistoryEntry =>
  isRecord(value) &&
  Array.isArray(value.values) &&
  value.values.every((cellValue) => typeof cellValue === "string") &&
  (value.selectedCellIndex === null || isNonNegativeInteger(value.selectedCellIndex));
const isPersistedCompactGridHistory = (value: unknown): value is PersistedCompactGridHistory =>
  isRecord(value) &&
  Array.isArray(value.undo) &&
  value.undo.length <= gridHistoryLimit &&
  value.undo.every(isPersistedCompactGridHistoryEntry) &&
  Array.isArray(value.redo) &&
  value.redo.length <= gridHistoryLimit &&
  value.redo.every(isPersistedCompactGridHistoryEntry);

const cloneGridCell = (cell: PuzzleCell): PuzzleCell => ({ ...cell });
const gridCellKey = ({ row, column }: GridCellSelection) => `${row}:${column}`;

const getMutableGridCellIndexes = (baselineCells: PuzzleCell[]) =>
  baselineCells.reduce<number[]>((indexes, cell, index) => {
    if (!cell.locked) indexes.push(index);
    return indexes;
  }, []);

const getGridCellIndex = (cells: PuzzleCell[], selection: GridCellSelection | null) => {
  if (!selection) return null;
  const index = cells.findIndex((cell) => cell.row === selection.row && cell.column === selection.column);
  return index >= 0 ? index : null;
};

const buildPersistedCompactGridHistoryEntry = (
  entry: GridHistoryEntry,
  baselineCells: PuzzleCell[],
  mutableCellIndexes: number[],
): PersistedCompactGridHistoryEntry => ({
  values: mutableCellIndexes.map((index) => {
    const cell = entry.cells[index];
    return cell?.candidates ? `?${cell.candidates}` : cell?.value ?? "";
  }),
  selectedCellIndex: getGridCellIndex(baselineCells, entry.selectedGridCell),
});

const buildPersistedCompactGridHistory = (
  history: { undoStack: GridHistoryEntry[]; redoStack: GridHistoryEntry[] },
  baselineCells: PuzzleCell[],
): PersistedCompactGridHistory => {
  const normalized = cloneGridHistoryState(history);
  const mutableCellIndexes = getMutableGridCellIndexes(baselineCells);
  return {
    undo: normalized.undoStack.map((entry) => buildPersistedCompactGridHistoryEntry(entry, baselineCells, mutableCellIndexes)),
    redo: normalized.redoStack.map((entry) => buildPersistedCompactGridHistoryEntry(entry, baselineCells, mutableCellIndexes)),
  };
};

const clonePersistedCompactGridHistory = (history: PersistedCompactGridHistory): PersistedCompactGridHistory => ({
  undo: history.undo.map((entry) => ({ values: [...entry.values], selectedCellIndex: entry.selectedCellIndex })),
  redo: history.redo.map((entry) => ({ values: [...entry.values], selectedCellIndex: entry.selectedCellIndex })),
});

const buildPersistedPuzzleProgress = (session: PuzzleSession): PersistedPuzzleProgress | null => {
  if (session.kind === "crossword") {
    const progress = restoreCrosswordProgress(session.puzzle, session.progress);
    return progress ? { kind: "crossword", letters: progress.letters, ...(progress.history ? { history: progress.history } : {}) } : null;
  }
  if (session.kind === "word-search") {
    const progress = restoreWordSearchProgress(session.puzzle, session.progress);
    return progress ? { kind: "word-search", found: [...progress.found] } : null;
  }
  if (session.kind === "cards") {
    return {
      kind: "cards",
      stacks: session.progress.cardStacks.map(buildPersistedCardStack),
      selectedCard: session.progress.selectedCard ? { ...session.progress.selectedCard } : null,
      stats: { ...session.progress.solitaireStats },
      undoStack: buildPersistedSolitaireHistory(session.progress.undoStack),
      redoStack: buildPersistedSolitaireHistory(session.progress.redoStack),
    };
  }

  if (session.kind === "tiles") {
    if (session.puzzle.puzzleId === "jigsaw") {
      if (!session.progress.jigsawRuntime) return null;
      const stored = buildPersistedJigsawRuntime(session.progress.jigsawRuntime, session.puzzle.tiles);
      if (stored) return { kind: "jigsaw", runtime: stored };
      // A damaged history must not prevent a valid current workspace from being saved.
      const current = buildPersistedJigsawRuntime({
        snapshot: session.progress.jigsawRuntime.snapshot,
        history: { undoStack: [], redoStack: [] },
      }, session.puzzle.tiles);
      return current ? { kind: "jigsaw", runtime: current } : null;
    }
    return {
      kind: "tiles",
      tileOrder: (session.progress.imageTileRuntime?.state.tiles ?? session.puzzle.tiles)
        .map(({ id, currentIndex }) => ({ id, currentIndex })),
      selectedTileId: null,
      ...(session.progress.imageTileRuntime
        ? {
            imageTileMoveCount: session.progress.imageTileRuntime.state.moveCount,
            imageTileHistory: {
              undo: session.progress.imageTileRuntime.history.undoStack
                .slice(-imageTileHistoryLimit).map(buildCompactImageTileHistoryEntry),
              redo: session.progress.imageTileRuntime.history.redoStack
                .slice(-imageTileHistoryLimit).map(buildCompactImageTileHistoryEntry),
            },
          }
        : {}),
    };
  }

  const baselineCells = prepareGridCells(session.puzzle);
  const history = buildPersistedCompactGridHistory({
    undoStack: session.progress.undoStack ?? [],
    redoStack: session.progress.redoStack ?? [],
  }, baselineCells);
  return {
    kind: "grid",
    ...(session.progress.checkedClues?.length ? { checkedClues: [...session.progress.checkedClues] } : {}),
    cells: session.progress.cells.map(cloneGridCell),
    selectedCell: session.progress.selectedCell ? { ...session.progress.selectedCell } : null,
    ...(history.undo.length > 0 || history.redo.length > 0 ? { history } : {}),
  };
};

export const buildPersistedPuzzleSession = (
  resource: PuzzleResourceIdentity,
  session: PuzzleSession,
): PersistedPuzzleSession | null => {
  if (session.puzzle.puzzleId !== resource.puzzleId || !resource.generationId) return null;
  const progress = buildPersistedPuzzleProgress(session);
  if (!progress) return null;

  return {
    puzzleId: resource.puzzleId,
    generationId: resource.generationId,
    baselineChecksum: session.puzzle.checksum,
    progress,
    updatedAt: new Date().toISOString(),
  };
};

export const completePersistedPuzzleSession = (session: PersistedPuzzleSession, completedAt = new Date().toISOString()): PersistedPuzzleSession => ({
  ...session,
  completedAt,
  progress:
    session.progress.kind === "cards"
      ? { ...session.progress, undoStack: [], redoStack: [], selectedCard: null }
      : session.progress,
  updatedAt: completedAt,
});

const isPersistedCardProgress = (value: Record<string, unknown>): value is PersistedCardProgress =>
  Array.isArray(value.stacks) &&
  value.stacks.every(isPersistedCardStack) &&
  isCardSelection(value.selectedCard) &&
  isSolitaireStats(value.stats) &&
  Array.isArray(value.undoStack) &&
  value.undoStack.every(isPersistedSolitaireHistoryEntry) &&
  Array.isArray(value.redoStack) &&
  value.redoStack.every(isPersistedSolitaireHistoryEntry);

const isPersistedTileProgress = (value: Record<string, unknown>): value is PersistedTileProgress =>
  Array.isArray(value.tileOrder) &&
  value.tileOrder.every(isPersistedTileOrderEntry) &&
  (value.selectedTileId === null || typeof value.selectedTileId === "string");

const isPersistedGridProgress = (value: Record<string, unknown>): value is PersistedGridProgress =>
  Array.isArray(value.cells) &&
  value.cells.every(isPuzzleCell) &&
  (value.checkedClues === undefined || (Array.isArray(value.checkedClues) && value.checkedClues.every(isNonNegativeInteger))) &&
  isGridCellSelection(value.selectedCell) &&
  (value.history === undefined || isPersistedCompactGridHistory(value.history));

const isPersistedPuzzleProgress = (value: unknown, cellCount: number): value is PersistedPuzzleProgress => {
  if (!isRecord(value)) return false;
  if (value.kind === "crossword") return typeof value.letters === "string" && value.letters.length === cellCount && !/[^#.A-Z]/.test(value.letters)
    && (value.history === undefined || isCrosswordHistory(value.history, value.letters));
  if (value.kind === "word-search") return Array.isArray(value.found) &&
    value.found.every(word => typeof word === "string") && new Set(value.found).size === value.found.length;
  if (value.kind === "cards") return isPersistedCardProgress(value);
  if (value.kind === "tiles") return isPersistedTileProgress(value);
  if (value.kind === "jigsaw") return hasPersistedJigsawCurrent(value.runtime);
  return value.kind === "grid" && isPersistedGridProgress(value);
};

const isPersistedPuzzleSession = (value: unknown): value is PersistedPuzzleSession => {
  if (
    !isRecord(value) ||
    !isPuzzleId(value.puzzleId) ||
    typeof value.generationId !== "string" ||
    value.generationId.length === 0 ||
    typeof value.baselineChecksum !== "string" ||
    value.baselineChecksum.length === 0 ||
    typeof value.updatedAt !== "string" ||
    (value.completedAt !== undefined && typeof value.completedAt !== "string")
  ) return false;

  const decoded = decodeGenerationId(value.puzzleId, value.generationId);
  if (!decoded.ok || !isPersistedPuzzleProgress(value.progress, decoded.identity.width * decoded.identity.height)) return false;
  const progress = value.progress;
  if (value.puzzleId === "jigsaw") {
    if (progress.kind !== "jigsaw") return false;
  } else if (progress.kind === "jigsaw") return false;
  if ((value.puzzleId === "crossword") !== (progress.kind === "crossword")) return false;
  if ((value.puzzleId === "word-search") !== (progress.kind === "word-search")) return false;

  return true;
};

const isStoredResourceKey = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

const isPersistedPuzzleSessionMetadata = (value: unknown): value is PersistedPuzzleSessionMetadata =>
  isRecord(value) &&
  isStoredResourceKey(value.activeResourceKey) &&
  Array.isArray(value.savedResourceKeys) &&
  value.savedResourceKeys.every(isStoredResourceKey) &&
  typeof value.updatedAt === "string";

const clonePersistedPuzzleProgress = (progress: PersistedPuzzleProgress): PersistedPuzzleProgress => {
  if (progress.kind === "crossword") return { kind: "crossword", letters: progress.letters,
    ...(progress.history ? { history: { undo: [...progress.history.undo], redo: [...progress.history.redo] } } : {}) };
  if (progress.kind === "word-search") return { kind: "word-search", found: [...progress.found] };
  if (progress.kind === "cards") {
    return {
      kind: "cards",
      stacks: progress.stacks.map(clonePersistedCardStack),
      selectedCard: progress.selectedCard ? { ...progress.selectedCard } : null,
      stats: { ...progress.stats },
      undoStack: trimPersistedSolitaireHistory(progress.undoStack),
      redoStack: trimPersistedSolitaireHistory(progress.redoStack),
    };
  }

  if (progress.kind === "jigsaw") {
    return { kind: "jigsaw", runtime: normalizePersistedJigsawRuntime(progress.runtime)! };
  }

  if (progress.kind === "tiles") {
    return {
      kind: "tiles",
      tileOrder: progress.tileOrder.map(({ id, currentIndex }) => ({ id, currentIndex })),
      selectedTileId: progress.selectedTileId ?? null,
      ...(isNonNegativeInteger(progress.imageTileMoveCount)
        ? { imageTileMoveCount: progress.imageTileMoveCount }
        : {}),
      ...(isCompactImageTileHistory(progress.imageTileHistory)
        ? { imageTileHistory: cloneCompactImageTileHistory(progress.imageTileHistory) }
        : {}),
    };
  }

  return {
    kind: "grid",
    ...(progress.checkedClues?.length ? { checkedClues: [...progress.checkedClues] } : {}),
    cells: progress.cells.map(cloneGridCell),
    selectedCell: progress.selectedCell ? { ...progress.selectedCell } : null,
    ...(progress.history ? { history: clonePersistedCompactGridHistory(progress.history) } : {}),
  };
};

export const clonePersistedPuzzleSession = (session: PersistedPuzzleSession): PersistedPuzzleSession => ({
  ...session,
  progress: clonePersistedPuzzleProgress(session.progress),
});

const restoreGridCell = (puzzle: GridGeneratedPuzzle, baseline: PuzzleCell, persistedValue: string): PuzzleCell => {
  if (baseline.locked) return cloneGridCell(baseline);
  if (puzzle.puzzleId === "minesweeper" || puzzle.puzzleId === "slitherlink" || puzzle.puzzleId === "logic-grid") return { ...baseline, value: persistedValue };
  if (puzzle.puzzleId === "peg-solitaire") return pegCell(baseline.row * 7 + baseline.column, persistedValue);
  if (puzzle.puzzleId === "nonogram") {
    return {
      ...baseline,
      value: persistedValue,
      tone: persistedValue === "■" ? "accent" : "empty",
      ariaLabel: `${persistedValue === "■" ? "Filled" : persistedValue === "×" ? "Marked empty" : "Unmarked"} nonogram cell at row ${baseline.row + 1}, column ${baseline.column + 1}`,
    };
  }
  return {
    ...baseline,
    value: persistedValue,
    tone: "empty",
    ariaLabel: `${persistedValue || "Empty"} cell at row ${baseline.row + 1}, column ${baseline.column + 1}`,
  };
};

const restorePersistedGridSnapshot = (
  puzzle: GridGeneratedPuzzle,
  cellsToRestore: PuzzleCell[],
  selectedCell: GridCellSelection | null,
  baselineCells: PuzzleCell[],
) => {
  if (cellsToRestore.length !== baselineCells.length) return null;

  const persistedCells = new Map<string, PuzzleCell>();
  for (const cell of cellsToRestore) {
    const key = gridCellKey(cell);
    if (persistedCells.has(key)) return null;
    persistedCells.set(key, cell);
  }

  const cells: PuzzleCell[] = [];
  for (const baseline of baselineCells) {
    const persisted = persistedCells.get(gridCellKey(baseline));
    if (!persisted) return null;
    if (baseline.locked && (!persisted.locked || persisted.value !== baseline.value)) return null;
    if (puzzle.puzzleId === "slitherlink" && (!isEdgeMark(persisted.value) || persisted.candidates)) return null;
    if (puzzle.puzzleId === "logic-grid" && (!isLogicMark(persisted.value) || persisted.candidates)) return null;
    if (puzzle.puzzleId === "peg-solitaire" && !baseline.locked && !["●", "○"].includes(persisted.value)) return null;
    if (puzzle.puzzleId === "calcudoku" && (!validCalcudokuEntry(puzzle.width, persisted.value, persisted.candidates) || (baseline.locked && persisted.candidates))) return null;
    const restored = restoreGridCell(puzzle, baseline, persisted.value);
    cells.push(puzzle.puzzleId === "calcudoku" && persisted.candidates ? { ...restored, candidates: persisted.candidates } : restored);
  }

  if (persistedCells.size !== baselineCells.length) return null;
  if (puzzle.puzzleId === "minesweeper" && !isValidMineProgress(puzzle, cells)) return null;
  if (selectedCell && !persistedCells.has(gridCellKey(selectedCell))) return null;
  if (puzzle.puzzleId === "peg-solitaire" && (pegCount(cells) === 0 || pegCount(cells) > pegCount(baselineCells))) return null;

  return {
    cells,
    selectedGridCell: selectedCell ? { ...selectedCell } : null,
  };
};

const restorePersistedCompactGridHistoryEntry = (
  entry: PersistedCompactGridHistoryEntry,
  puzzle: GridGeneratedPuzzle,
  baselineCells: PuzzleCell[],
  mutableCellIndexes: number[],
): GridHistoryEntry | null => {
  if (entry.values.length !== mutableCellIndexes.length) return null;
  if (entry.selectedCellIndex !== null && entry.selectedCellIndex >= baselineCells.length) return null;

  const cells = baselineCells.map(cloneGridCell);
  for (let valueIndex = 0; valueIndex < mutableCellIndexes.length; valueIndex += 1) {
    const cellIndex = mutableCellIndexes[valueIndex];
    const baseline = baselineCells[cellIndex];
    const value = entry.values[valueIndex];
    if (!baseline || value === undefined) return null;
    if (puzzle.puzzleId === "slitherlink" && !isEdgeMark(value)) return null;
    if (puzzle.puzzleId === "logic-grid" && !isLogicMark(value)) return null;
    if (puzzle.puzzleId === "peg-solitaire" && !["●", "○"].includes(value)) return null;
    if (puzzle.puzzleId === "calcudoku") {
      const candidates = value.startsWith("?") ? value.slice(1) : "";
      const entryValue = candidates ? "" : value;
      if (!validCalcudokuEntry(puzzle.width, entryValue, candidates)) return null;
      cells[cellIndex] = { ...restoreGridCell(puzzle, baseline, entryValue), ...(candidates ? { candidates } : {}) };
    } else cells[cellIndex] = restoreGridCell(puzzle, baseline, value);
  }

  if (puzzle.puzzleId === "peg-solitaire" && (pegCount(cells) === 0 || pegCount(cells) > pegCount(baselineCells))) return null;
  const selected = entry.selectedCellIndex === null ? null : baselineCells[entry.selectedCellIndex];
  return {
    cells,
    selectedGridCell: selected ? { row: selected.row, column: selected.column } : null,
  };
};

const restorePersistedGridProgress = (progress: PersistedGridProgress, puzzle: GridGeneratedPuzzle) => {
  const baselineCells = prepareGridCells(puzzle);
  const checked = progress.checkedClues ?? [];
  if (checked.some(i => !isNonNegativeInteger(i) || i >= (puzzle.logicScenario?.clues.length ?? 0)) ||
      new Set(checked).size !== checked.length) return null;
  const current = restorePersistedGridSnapshot(puzzle, progress.cells, progress.selectedCell, baselineCells);
  if (!current) return null;
  if (puzzle.puzzleId === "minesweeper" && (progress.history?.undo.length || progress.history?.redo.length)) return null;

  const mutableCellIndexes = getMutableGridCellIndexes(baselineCells);
  const restoreCompactHistoryStack = (entries: PersistedCompactGridHistoryEntry[]) => {
    const restored: GridHistoryEntry[] = [];
    for (const entry of entries) {
      const snapshot = restorePersistedCompactGridHistoryEntry(entry, puzzle, baselineCells, mutableCellIndexes);
      if (!snapshot) return null;
      restored.push(snapshot);
    }
    return restored;
  };

  const undoStack = restoreCompactHistoryStack(progress.history?.undo ?? []);
  const redoStack = restoreCompactHistoryStack(progress.history?.redo ?? []);
  if (!undoStack || !redoStack) return null;

  return {
    ...(checked.length ? { checkedClues: [...checked] } : {}),
    cells: current.cells,
    selectedCell: current.selectedGridCell,
    undoStack,
    redoStack,
  };
};

const restorePersistedTilePuzzle = (progress: PersistedTileProgress, puzzle: ImageTileGeneratedPuzzle): ImageTileGeneratedPuzzle | null => {
  const boardCellCount = puzzle.width * puzzle.height;
  const expectedTileCount = puzzle.puzzleId === "sliding-puzzle" ? boardCellCount - 1 : boardCellCount;
  if (progress.tileOrder.length !== expectedTileCount || puzzle.tiles.length !== expectedTileCount) return null;

  const currentIndexCount = boardCellCount;
  const tileIndexes = new Map<string, number>();
  const usedIndexes = new Set<number>();
  for (const { id, currentIndex } of progress.tileOrder) {
    if (tileIndexes.has(id) || currentIndex >= currentIndexCount || usedIndexes.has(currentIndex)) return null;
    tileIndexes.set(id, currentIndex);
    usedIndexes.add(currentIndex);
  }

  if (puzzle.tiles.some((tile) => !tileIndexes.has(tile.id))) return null;

  const tiles = puzzle.tiles.map((tile) => ({ ...tile, currentIndex: tileIndexes.get(tile.id) ?? tile.currentIndex }));
  if (puzzle.puzzleId === "sliding-puzzle") {
    const emptyIndex = Array.from({ length: boardCellCount }, (_, index) => index).find((index) => !usedIndexes.has(index));
    if (emptyIndex === undefined) return null;
    return { ...puzzle, tiles, emptyIndex };
  }

  return { ...puzzle, tiles };
};

export const restorePuzzleSessionFromPersisted = (
  persisted: PersistedPuzzleSession,
  generatedPuzzle: GeneratedPuzzle,
): PuzzleSession | null => {
  if (
    generatedPuzzle.puzzleId !== persisted.puzzleId ||
    generatedPuzzle.checksum !== persisted.baselineChecksum
  ) return null;

  if (persisted.progress.kind === "crossword" && generatedPuzzle.kind === "crossword") {
    const progress = restoreCrosswordProgress(generatedPuzzle, { baselineChecksum: persisted.baselineChecksum, letters: persisted.progress.letters, history: persisted.progress.history });
    return progress ? { kind: "crossword", puzzle: generatedPuzzle, progress: { kind: "crossword", ...progress } } : null;
  }

  if (persisted.progress.kind === "word-search" && generatedPuzzle.kind === "word-search") {
    const progress = restoreWordSearchProgress(generatedPuzzle, { baselineChecksum: persisted.baselineChecksum, found: persisted.progress.found });
    return progress ? { kind: "word-search", puzzle: generatedPuzzle, progress: { kind: "word-search", ...progress } } : null;
  }

  if (persisted.progress.kind === "cards" && generatedPuzzle.kind === "cards") {
    const stacks = restorePersistedCardStacks(persisted.progress.stacks, generatedPuzzle.stacks);
    const undoStack = restorePersistedSolitaireHistory(persisted.progress.undoStack, generatedPuzzle.stacks);
    const redoStack = restorePersistedSolitaireHistory(persisted.progress.redoStack, generatedPuzzle.stacks);
    if (!stacks || !undoStack || !redoStack || !isValidCardSelectionForStacks(persisted.progress.selectedCard, stacks)) return null;

    return {
      kind: "cards",
      puzzle: { ...generatedPuzzle, stacks: generatedPuzzle.stacks.map(cloneCardStack) },
      progress: {
        kind: "cards",
        cardStacks: stacks,
        selectedCard: persisted.progress.selectedCard ? { ...persisted.progress.selectedCard } : null,
        solitaireStats: { ...persisted.progress.stats },
        undoStack,
        redoStack,
      },
    };
  }

  if (persisted.progress.kind === "jigsaw" && generatedPuzzle.kind === "tiles" &&
      generatedPuzzle.puzzleId === "jigsaw") {
    const runtime = restorePersistedJigsawRuntime(persisted.progress.runtime, generatedPuzzle.tiles);
    return runtime ? {
      kind: "tiles",
      puzzle: generatedPuzzle,
      progress: { kind: "tiles", jigsawRuntime: runtime },
    } : null;
  }

  if (persisted.progress.kind === "tiles" && generatedPuzzle.kind === "tiles" &&
      generatedPuzzle.puzzleId !== "jigsaw") {
    const restoredPuzzle = restorePersistedTilePuzzle(persisted.progress, generatedPuzzle);
    if (!restoredPuzzle) return null;
    const imageTileRuntime: ImageTileActionRuntime | null =
      isNonNegativeInteger(persisted.progress.imageTileMoveCount)
      ? cloneImageTileActionRuntime({
          state: {
            tiles: restoredPuzzle.tiles.map((tile) => ({ ...tile })),
            ...(restoredPuzzle.puzzleId === "sliding-puzzle" ? { emptyIndex: restoredPuzzle.emptyIndex } : {}),
            moveCount: persisted.progress.imageTileMoveCount,
          },
          history: restoreCompactImageTileHistory(
            generatedPuzzle as ImageTileGeneratedPuzzle,
            persisted.progress.imageTileHistory,
          ),
        })
      : null;
    return {
      kind: "tiles",
      // Image-tile progress lives in the session, not in the regenerated baseline.
      puzzle: imageTileRuntime ? generatedPuzzle : restoredPuzzle,
      progress: {
        kind: "tiles",
        ...(imageTileRuntime ? { imageTileRuntime } : {}),
      },
    };
  }

  if (persisted.progress.kind === "grid" && generatedPuzzle.kind === "grid") {
    const restoredProgress = restorePersistedGridProgress(persisted.progress, generatedPuzzle);
    if (!restoredProgress) return null;
    return {
      kind: "grid",
      puzzle: generatedPuzzle,
      progress: { kind: "grid", ...restoredProgress },
    };
  }

  return null;
};

const sessionStorageKey = (resourceKey: string) =>
  `${persistenceSessionStorageKeyPrefix}${resourceKey}`;

const readPersistedMetadata = (): PersistedPuzzleSessionMetadata | null => {
  const rawMetadata = window.localStorage.getItem(persistenceMetadataStorageKey);
  if (!rawMetadata) return null;

  try {
    const metadata: unknown = JSON.parse(rawMetadata);
    return isPersistedPuzzleSessionMetadata(metadata) ? metadata : null;
  } catch {
    return null;
  }
};

const readPersistedSession = (resourceKey: string): PersistedPuzzleSession | null => {
  const rawSession = window.localStorage.getItem(sessionStorageKey(resourceKey));
  if (!rawSession) return null;

  try {
    const session: unknown = JSON.parse(rawSession);
    if (!isPersistedPuzzleSession(session)) return null;
    return makePuzzleResourceKey(session.puzzleId, session.generationId) === resourceKey
      ? clonePersistedPuzzleSession(session)
      : null;
  } catch {
    return null;
  }
};

const comparePersistedSessionRecency = (
  left: [PuzzleResourceKey, PersistedPuzzleSession],
  right: [PuzzleResourceKey, PersistedPuzzleSession],
) => {
  const updatedAtOrder = right[1].updatedAt.localeCompare(left[1].updatedAt);
  return updatedAtOrder !== 0 ? updatedAtOrder : left[0].localeCompare(right[0]);
};

const repairPersistedPuzzleSessionMetadata = (
  metadata: PersistedPuzzleSessionMetadata,
  activeResourceKey: PuzzleResourceKey | null,
  sessions: PersistedPuzzleSessionCache,
) => {
  const retainedResourceKeys = Object.keys(sessions) as PuzzleResourceKey[];
  const retained = new Set<string>(retainedResourceKeys);

  try {
    for (const resourceKey of new Set([metadata.activeResourceKey, ...metadata.savedResourceKeys])) {
      if (!retained.has(resourceKey)) window.localStorage.removeItem(sessionStorageKey(resourceKey));
    }

    if (!activeResourceKey) {
      window.localStorage.removeItem(persistenceMetadataStorageKey);
      return;
    }

    const metadataChanged =
      activeResourceKey !== metadata.activeResourceKey ||
      retainedResourceKeys.length !== metadata.savedResourceKeys.length ||
      retainedResourceKeys.some((resourceKey, index) => resourceKey !== metadata.savedResourceKeys[index]);

    if (metadataChanged) {
      window.localStorage.setItem(persistenceMetadataStorageKey, JSON.stringify({
        activeResourceKey,
        savedResourceKeys: retainedResourceKeys,
        updatedAt: metadata.updatedAt,
      } satisfies PersistedPuzzleSessionMetadata));
    }
  } catch {
    // Persistence cleanup is best-effort; valid in-memory sessions remain usable.
  }
};

export const loadPersistedPuzzleSessions = (): PersistedPuzzleSessions | null => {
  if (typeof window === "undefined") return null;

  const metadata = readPersistedMetadata();
  if (!metadata) return null;

  const sessions: PersistedPuzzleSessionCache = {};
  for (const resourceKey of new Set([metadata.activeResourceKey, ...metadata.savedResourceKeys])) {
    const session = readPersistedSession(resourceKey);
    if (session) sessions[resourceKey as PuzzleResourceKey] = session;
  }

  const requestedActiveResourceKey = metadata.activeResourceKey as PuzzleResourceKey;
  const activeResourceKey = sessions[requestedActiveResourceKey]
    ? requestedActiveResourceKey
    : (Object.entries(sessions) as Array<[PuzzleResourceKey, PersistedPuzzleSession]>)
        .sort(comparePersistedSessionRecency)[0]?.[0] ?? null;

  repairPersistedPuzzleSessionMetadata(metadata, activeResourceKey, sessions);
  return activeResourceKey ? { activeResourceKey, sessions } : null;
};


const isStorageQuotaError = (error: unknown) =>
  isRecord(error) && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED");

/** Keep the current board even when all of its history will not fit in browser storage. */
const writePersistedActiveSession = (resourceKey: PuzzleResourceKey, session: PersistedPuzzleSession) => {
  const key = sessionStorageKey(resourceKey);
  if (session.progress.kind !== "jigsaw") {
    window.localStorage.setItem(key, JSON.stringify(session));
    return;
  }

  let runtime = session.progress.runtime;
  for (;;) {
    try {
      window.localStorage.setItem(key, JSON.stringify({
        ...session,
        progress: { kind: "jigsaw", runtime },
      }));
      return;
    } catch (error) {
      if (!isStorageQuotaError(error) || (!runtime.undo.length && !runtime.redo.length)) throw error;
      // Oldest patches can be dropped without affecting newer reverse-patch dependencies.
      const trimUndo = runtime.undo.length >= runtime.redo.length && runtime.undo.length > 0;
      runtime = {
        ...runtime,
        undo: trimUndo ? runtime.undo.slice(Math.max(1, Math.ceil(runtime.undo.length / 2))) : runtime.undo,
        redo: !trimUndo ? runtime.redo.slice(Math.max(1, Math.ceil(runtime.redo.length / 2))) : runtime.redo,
      };
    }
  }
};

export const savePersistedPuzzleSessions = ({ activeResourceKey, sessions }: RuntimePuzzleSessions) => {
  if (typeof window === "undefined") return;

  const previousSavedResourceKeys = readPersistedMetadata()?.savedResourceKeys ?? [];
  const savedResourceKeys = new Set(previousSavedResourceKeys);
  const activeSession = sessions[activeResourceKey];
  if (!activeSession) return;

  const separator = activeResourceKey.indexOf("/");
  if (separator <= 0 || separator === activeResourceKey.length - 1) return;
  const puzzleId = activeResourceKey.slice(0, separator) as PuzzleId;
  const generationId = activeResourceKey.slice(separator + 1);
  const persistedActiveSession = buildPersistedPuzzleSession({ puzzleId, generationId }, activeSession);

  if (persistedActiveSession) {
    savedResourceKeys.add(activeResourceKey);
    writePersistedActiveSession(activeResourceKey, persistedActiveSession);
  } else {
    savedResourceKeys.delete(activeResourceKey);
    window.localStorage.removeItem(sessionStorageKey(activeResourceKey));
  }

  const metadata: PersistedPuzzleSessionMetadata = {
    activeResourceKey,
    savedResourceKeys: [...savedResourceKeys],
    updatedAt: new Date().toISOString(),
  };

  window.localStorage.setItem(persistenceMetadataStorageKey, JSON.stringify(metadata));
};

export const clearPersistedPuzzleSessions = () => {
  if (typeof window === "undefined") return;
  const metadata = readPersistedMetadata();
  if (metadata) {
    for (const resourceKey of metadata.savedResourceKeys) {
      window.localStorage.removeItem(sessionStorageKey(resourceKey));
    }
  }
  window.localStorage.removeItem(persistenceMetadataStorageKey);
};
