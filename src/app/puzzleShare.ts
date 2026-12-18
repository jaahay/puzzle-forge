import { mineOutcome, mineCount, isRevealed } from "../games/minesweeper/rules";
import { pegCount } from "../games/pegSolitaire/rules";
import { isCrosswordComplete, restoreCrosswordProgress, type CrosswordProgress } from "../games/crossword/progress";
import type { CardStack, GeneratedPuzzle, PuzzleCell } from "../catalog/types";
import { getPuzzleDefinition } from "../catalog/puzzleCatalog";
import { getJigsawBoundaryMode, jigsawBoundaryModeLabels } from "../games/jigsaw/boundaryContours";
import { jigsawCutStyleLabels } from "../games/jigsaw/cutStyle";
import { jigsawSpecialPiecesModeLabels } from "../games/jigsaw/specialPieces";
import { solitaireDrawModeLabels, solitaireRedealLimitLabels, solitaireWasteModeLabels } from "../games/solitaire/variation";
import { normalizeSudokuVariation, sudokuVariationLabels } from "../games/sudoku/variation";
import { getWordSearchThemeTitle } from "../games/wordSearch/themes";
import type { ImageTileActionRuntime } from "../games/imageTiles/history";
import { isImageTileSolved } from "../games/imageTiles/state";
import { isJigsawAssemblySolved } from "../games/jigsaw/assembly";
import type { JigsawActionRuntime } from "../games/jigsaw/history";
import { isGridPuzzleSolved } from "../interactions/gridChecking";
import { isWordSearchComplete, restoreWordSearchProgress, type WordSearchProgress } from "../games/wordSearch/progress";
import { generatedPuzzleMatchesIdentity } from "./generationIdentity";
import { resolvePuzzleResourceSegment } from "./puzzleResourceIdentity";
import { appRoutePath, type AppRoute } from "./routes";
import type { SolitaireStats } from "./session";
import { getSolitaireFoundationCardCount, isSolitaireSolved } from "./solitaireTerminal";

export type PuzzleShareResource = {
  puzzleInstanceId: string;
  title: string;
  description?: string;
  artwork?: { src: string; alt: string };
  url: string;
};

export type PuzzleShareIntent = "puzzle" | "progress";

// Compose for a recipient, not for the space-constrained workspace header.
// Only public baseline facts belong here; progress is a separate opt-in report.
const getShareIdentity = (puzzle: GeneratedPuzzle): { title: string; lines: string[] } => {
  const title = getPuzzleDefinition(puzzle.puzzleId).title;
  const size = `${puzzle.width} × ${puzzle.height}`;
  const line = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(" · ");

  if (puzzle.kind === "crossword") {
    return { title: "Crossword", lines: [line(size, `${puzzle.entries.length} clues`)] };
  }
  if (puzzle.kind === "word-search") {
    return { title, lines: [
      line(getWordSearchThemeTitle(puzzle.theme), puzzle.difficulty),
      line(size, `${puzzle.targets.length} words`),
    ] };
  }
  if (puzzle.kind === "tiles") {
    if (puzzle.puzzleId === "jigsaw") {
      const mode = puzzle.specialPiecesMode;
      return { title, lines: [
        puzzle.asset.title,
        line(`${puzzle.tiles.length} pieces`, size),
        line(`${jigsawCutStyleLabels[puzzle.edgeModel.cutStyle]} cut`,
          `${jigsawBoundaryModeLabels[getJigsawBoundaryMode(puzzle.tiles)]} edges`,
          mode === "off" ? undefined : `Special pieces: ${jigsawSpecialPiecesModeLabels[mode]}`),
      ] };
    }
    return { title, lines: [puzzle.asset.title, size] };
  }
  if (puzzle.kind === "cards") {
    const variation = puzzle.solitaireVariation;
    // The knownSolvable flag is not a solver proof. Do not advertise it.
    return { title, lines: [
      line("Klondike", solitaireDrawModeLabels[variation.drawMode]),
      line(solitaireRedealLimitLabels[String(variation.redeals)], solitaireWasteModeLabels[variation.wasteMode]),
    ] };
  }
  if (puzzle.puzzleId === "minesweeper") return { title, lines: [line(size, puzzle.difficulty, `${mineCount(puzzle)} mines`)] };
  if (puzzle.puzzleId === "peg-solitaire") {
    return { title, lines: [line("English board", `${pegCount(puzzle.cells)} starting pegs`)] };
  }
  if (puzzle.puzzleId === "word-guess") {
    return { title, lines: [line(`${puzzle.width} letters`, `${puzzle.height} guesses`)] };
  }
  if (puzzle.puzzleId === "sudoku") {
    return { title, lines: [line(size, sudokuVariationLabels[normalizeSudokuVariation(puzzle.sudokuVariation)], puzzle.difficulty)] };
  }
  return { title, lines: [
    line(size, puzzle.difficulty),
    ...(puzzle.puzzleId === "nonogram" && puzzle.uniqueSolution === false ? ["Uniqueness not required"] : []),
  ] };
};

export const getPuzzleShareResource = (
  route: AppRoute,
  puzzle: GeneratedPuzzle | null,
  origin: string,
): PuzzleShareResource | null => {
  if (!puzzle || route.kind !== "resource") return null;
  const resolved = resolvePuzzleResourceSegment(route.puzzleId, route.generationId);
  if (!resolved.ok || !generatedPuzzleMatchesIdentity(puzzle, resolved.identity)) return null;

  // Share the committed canonical resource, never the browser's mutable selector,
  // query, fragment, prospective settings, or an unrelated mounted puzzle.
  const { title, lines } = getShareIdentity(puzzle);
  const provenance = resolved.identity.provenance;
  return {
    puzzleInstanceId: puzzle.id,
    title,
    description: [
      ...(provenance?.source === "daily" ? [`Daily ${provenance.dateStamp}`] : []),
      ...lines,
    ].join("\n"),
    ...(puzzle.kind === "tiles" ? { artwork: { src: puzzle.asset.files.thumbnail, alt: puzzle.asset.alt } } : {}),
    url: new URL(appRoutePath({ kind: "resource", ...resolved.canonicalResource }), origin).href,
  };
};

export type PuzzleShareProgress = {
  gridCells: PuzzleCell[] | null;
  cardStacks: CardStack[] | null;
  solitaireStats: SolitaireStats;
  imageTileRuntime: ImageTileActionRuntime | null;
  jigsawRuntime: JigsawActionRuntime | null;
  wordSearchProgress: WordSearchProgress | null;
  crosswordProgress?: CrosswordProgress | null;
};

// Summaries describe completed player intentions, never the values of cells,
// guesses, cards, positions, answer keys, or undo/redo snapshots.
export const formatPuzzleShareProgress = (
  puzzle: GeneratedPuzzle,
  progress: PuzzleShareProgress,
): string | null => {
  if (puzzle.kind === "crossword") {
    const state = restoreCrosswordProgress(puzzle, progress.crosswordProgress);
    if (!state) return null;
    const entered = [...state.letters].filter(letter => /^[A-Z]$/.test(letter)).length;
    if (!entered) return null;
    return isCrosswordComplete(puzzle, state) ? "Solved" : `In progress · ${entered} ${entered === 1 ? "letter" : "letters"} entered`;
  }
  if (puzzle.kind === "word-search") {
    const state = restoreWordSearchProgress(puzzle, progress.wordSearchProgress);
    if (!state || state.found.length === 0) return null;
    return `${isWordSearchComplete(puzzle, state) ? "Solved" : "In progress"} · ${state.found.length}/${puzzle.targets.length} words found`;
  }

  if (puzzle.kind === "grid") {
    // Word Guess owns submitted guesses and terminal outcome in its workspace.
    if (puzzle.puzzleId === "word-guess") return null;
    const cells = progress.gridCells;
    if (!cells || cells.length !== puzzle.cells.length) return null;
    if (puzzle.puzzleId === "peg-solitaire") {
      const count = pegCount(cells);
      return count === 1 ? "Solved · one peg remains" : count < pegCount(puzzle.cells) ? `In progress · ${count} pegs left` : null;
    }
    if (puzzle.puzzleId === "minesweeper") {
      const outcome = mineOutcome(puzzle, cells);
      const revealed = cells.filter(cell => isRevealed(cell.value)).length;
      return outcome === "solved" ? "Won · Minefield cleared" : outcome === "failed" ? "Mine hit" : cells.some(cell => cell.value) ? `In progress · ${revealed}/${cells.length - mineCount(puzzle)} safe squares revealed` : null;
    }
    const entered = cells.filter((cell, index) => !puzzle.cells[index]?.locked && cell.value !== "").length;
    const solved = isGridPuzzleSolved(puzzle, cells);
    if (!solved && entered === 0) return null;
    // Entry counts describe activity, not correctness or distance from completion.
    if (solved) return "Solved";
    if (puzzle.puzzleId === "slitherlink") return `In progress · ${entered} ${entered === 1 ? "edge" : "edges"} marked`;
    const label = puzzle.puzzleId === "nonogram" ? "marked" : "entered";
    return `In progress · ${entered} ${entered === 1 ? "cell" : "cells"} ${label}`;
  }

  if (puzzle.kind === "cards") {
    if (!progress.cardStacks) return null;
    const foundationCount = getSolitaireFoundationCardCount(progress.cardStacks);
    const moves = progress.solitaireStats.moveCount;
    const solved = isSolitaireSolved(progress.cardStacks);
    if (!solved && foundationCount === 0 && moves === 0 && progress.solitaireStats.drawCount === 0 &&
        progress.solitaireStats.recycleCount === 0) return null;
    const moveLabel = `${moves} ${moves === 1 ? "move" : "moves"}`;
    return solved ? `Won · ${moveLabel}` : `In progress · ${foundationCount}/52 cards in foundations · ${moveLabel}`;
  }

  // New puzzle families can publish their own progress via the shared workspace hook.
  if (puzzle.kind !== "tiles") return null;

  if (puzzle.puzzleId === "jigsaw") {
    const runtime = progress.jigsawRuntime;
    if (!runtime) return null;
    const { assembly } = runtime.snapshot;
    const largestGroup = Math.max(0, ...assembly.joinedComponents.map(component => component.length));
    const solved = isJigsawAssemblySolved(assembly, puzzle.tiles.length);
    if (solved) return "Completed";
    if (largestGroup === 0 && !assembly.anchoredPieceIds?.length && runtime.history.undoStack.length === 0) return null;
    return largestGroup > 1 ? `In progress · Largest group: ${largestGroup} pieces` : "In progress";
  }

  const state = progress.imageTileRuntime?.state;
  if (!state) return null;
  const solved = isImageTileSolved(state.tiles, state.emptyIndex, puzzle.width * puzzle.height);
  if (!solved && state.moveCount === 0) return null;
  return `${solved ? "Solved" : "In progress"} · ${state.moveCount} ${state.moveCount === 1 ? "move" : "moves"}`;
};

// The primary preview communicates what is being shared, not its serialization.
export const getPuzzleSharePreview = (
  resource: PuzzleShareResource,
  intent: PuzzleShareIntent,
  progress: string | null,
) => ({
  title: resource.title,
  description: resource.description ?? "",
  report: intent === "progress" ? progress : null,
  ...(resource.artwork ? { artwork: resource.artwork } : {}),
  destination: new URL(resource.url).host,
});

export type PuzzleSharePayload = { native: ShareData; copyText: string };

export const makePuzzleSharePayload = (
  resource: PuzzleShareResource,
  intent: PuzzleShareIntent,
  progress: string | null,
): PuzzleSharePayload => {
  const title = `${resource.title} · Puzzle Forge`;
  const identity = [title, ...(resource.description ? [resource.description] : [])].join("\n");
  const text = intent === "progress" && progress ? `${identity}\n\n${progress}` : identity;
  return {
    // Native targets receive the message and URL separately; clipboard and manual
    // copy serialize the same content with the link on its own line.
    native: { title, text, url: resource.url },
    copyText: `${text}\n\n${resource.url}`,
  };
};

type ShareTransport = {
  share?: (data: ShareData) => Promise<void>;
  canShare?: (data: ShareData) => boolean;
  clipboard?: { writeText: (text: string) => Promise<void> };
};

export const canUseNativePuzzleShare = (transport: ShareTransport, data: ShareData) => {
  try {
    return typeof transport.share === "function" && (transport.canShare?.(data) ?? true);
  } catch {
    return false;
  }
};

export const sharePuzzleNatively = async (transport: ShareTransport, data: ShareData) => {
  if (!canUseNativePuzzleShare(transport, data) || !transport.share) return "unavailable" as const;
  try {
    // Called directly from the user's activation. Resolution is a handoff, not
    // proof that a particular recipient received the message.
    await transport.share(data);
    return "handed-off" as const;
  } catch (error) {
    return typeof error === "object" && error !== null && "name" in error && error.name === "AbortError"
      ? "cancelled" as const
      : "unavailable" as const;
  }
};

export const copyPuzzleShare = async (transport: ShareTransport, text: string) => {
  try {
    if (!transport.clipboard) return false;
    await transport.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

