import { defaultWordSearchTheme, type WordSearchTheme } from "../games/wordSearch/themes";
import type {
  GeneratedPuzzle,
  JigsawBoundaryMode,
  JigsawCutStyle,
  JigsawSpecialPiecesMode,
  PuzzleDifficulty,
  PuzzleId,
  SolitaireVariation,
  SudokuVariation,
} from "../catalog/types";
import { isImageBackedPuzzleId } from "../games/imageAssets";
import {
  getJigsawBoundaryMode,
  normalizeJigsawBoundaryMode,
} from "../games/jigsaw/boundaryContours";
import { normalizeJigsawCutStyle } from "../games/jigsaw/cutStyle";
import { normalizeJigsawSpecialPiecesMode } from "../games/jigsaw/specialPieces";
import { normalizeSolitaireVariation, solitaireVariationsEqual } from "../games/solitaire/variation";
import { normalizeSudokuVariation } from "../games/sudoku/variation";
import { puzzleProvenanceMatches, type PuzzleProvenance } from "./puzzleProvenance";

export type GenerationRuntimeSettings = {
  seed: string;
  wordSearchTheme?: WordSearchTheme;
  width: number;
  height: number;
  difficulty: PuzzleDifficulty;
  requireUniqueSolution: boolean;
  sudokuVariation: SudokuVariation;
  solitaireVariation: SolitaireVariation;
  jigsawCutStyle?: JigsawCutStyle;
  jigsawBoundaryMode?: JigsawBoundaryMode;
  jigsawSpecialPiecesMode?: JigsawSpecialPiecesMode;
};

export type GenerationIdentity = GenerationRuntimeSettings & {
  puzzleId: PuzzleId;
  imageId?: string;
  provenance?: PuzzleProvenance;
};

export const getGeneratedPuzzleRuntimeSettings = (
  puzzle: GeneratedPuzzle,
  fallback: GenerationRuntimeSettings,
): GenerationRuntimeSettings => ({
  seed: puzzle.seed,
  wordSearchTheme: puzzle.kind === "word-search" ? puzzle.theme : undefined,
  width: puzzle.width,
  height: puzzle.height,
  difficulty: puzzle.difficulty ?? fallback.difficulty,
  requireUniqueSolution: puzzle.uniqueSolution ?? fallback.requireUniqueSolution,
  sudokuVariation:
    puzzle.puzzleId === "sudoku"
      ? normalizeSudokuVariation(puzzle.sudokuVariation)
      : fallback.sudokuVariation,
  solitaireVariation:
    puzzle.kind === "cards"
      ? normalizeSolitaireVariation(puzzle.solitaireVariation)
      : fallback.solitaireVariation,
  jigsawCutStyle:
    puzzle.kind === "tiles" && puzzle.puzzleId === "jigsaw"
      ? normalizeJigsawCutStyle(puzzle.edgeModel.cutStyle)
      : fallback.jigsawCutStyle,
  jigsawBoundaryMode:
    puzzle.kind === "tiles" && puzzle.puzzleId === "jigsaw"
      ? getJigsawBoundaryMode(puzzle.tiles)
      : fallback.jigsawBoundaryMode,
  jigsawSpecialPiecesMode:
    puzzle.kind === "tiles" && puzzle.puzzleId === "jigsaw"
      ? normalizeJigsawSpecialPiecesMode(puzzle.specialPiecesMode)
      : fallback.jigsawSpecialPiecesMode,
});

export const generatedPuzzleMatchesIdentity = (
  puzzle: GeneratedPuzzle | null,
  identity: GenerationIdentity,
) => {
  if (
    !puzzle ||
    puzzle.puzzleId !== identity.puzzleId ||
    puzzle.seed !== identity.seed ||
    !puzzleProvenanceMatches(puzzle, identity.provenance)
  ) {
    return false;
  }

  if (puzzle.kind === "crossword") return puzzle.width === identity.width && puzzle.height === identity.height;

  if (puzzle.kind === "word-search") return puzzle.difficulty === identity.difficulty &&
    puzzle.theme === (identity.wordSearchTheme ?? defaultWordSearchTheme) &&
    puzzle.width === identity.width && puzzle.height === identity.height;

  if (puzzle.kind === "grid" && (puzzle.width !== identity.width || puzzle.height !== identity.height)) {
    return false;
  }

  if (
    puzzle.puzzleId === "sudoku" &&
    (puzzle.difficulty !== identity.difficulty ||
      normalizeSudokuVariation(puzzle.sudokuVariation) !== normalizeSudokuVariation(identity.sudokuVariation))
  ) {
    return false;
  }

  if (
    puzzle.puzzleId === "nonogram" &&
    (puzzle.difficulty !== identity.difficulty || Boolean(puzzle.uniqueSolution) !== identity.requireUniqueSolution)
  ) {
    return false;
  }

  if ((puzzle.puzzleId === "slitherlink" || puzzle.puzzleId === "logic-grid") && (puzzle.difficulty !== identity.difficulty || !puzzle.uniqueSolution || !identity.requireUniqueSolution)) return false;

  if ((puzzle.puzzleId === "futoshiki" || puzzle.puzzleId === "calcudoku" || puzzle.puzzleId === "minesweeper") && puzzle.difficulty !== identity.difficulty) {
    return false;
  }

  if (
    puzzle.puzzleId === "klondike-solitaire" &&
    (puzzle.kind !== "cards" ||
      !solitaireVariationsEqual(
        normalizeSolitaireVariation(puzzle.solitaireVariation),
        normalizeSolitaireVariation(identity.solitaireVariation),
      ))
  ) {
    return false;
  }

  if (puzzle.puzzleId === "jigsaw") {
    return (
      puzzle.kind === "tiles" &&
      puzzle.width === identity.width &&
      puzzle.height === identity.height &&
      puzzle.asset.id === identity.imageId &&
      normalizeJigsawCutStyle(puzzle.edgeModel.cutStyle) ===
        normalizeJigsawCutStyle(identity.jigsawCutStyle) &&
      getJigsawBoundaryMode(puzzle.tiles) ===
        normalizeJigsawBoundaryMode(identity.jigsawBoundaryMode) &&
      normalizeJigsawSpecialPiecesMode(puzzle.specialPiecesMode) ===
        normalizeJigsawSpecialPiecesMode(identity.jigsawSpecialPiecesMode)
    );
  }

  if (isImageBackedPuzzleId(puzzle.puzzleId)) {
    return (
      puzzle.kind === "tiles" &&
      puzzle.width === identity.width &&
      puzzle.height === identity.height &&
      puzzle.asset.id === identity.imageId
    );
  }

  return true;
};


