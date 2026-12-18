import { calcudokuProfiles } from "../games/calcudoku/profiles";
import { minesweeperProfiles } from "../games/minesweeper/rules";
import { wordSearchProfiles } from "../games/wordSearch/model";
import { defaultWordSearchTheme, isWordSearchTheme } from "../games/wordSearch/themes";
import { getPuzzleDefinition } from "../catalog/puzzleCatalog";
import type {
  GeneratedPuzzle,
  PuzzleDifficulty,
  PuzzleGenerationRequest,
  PuzzleId,
  SolitaireVariation,
  SudokuVariation,
} from "../catalog/types";
import { getPuzzleImageAsset, isImageBackedPuzzleId } from "../games/imageAssets";
import {
  getJigsawBoundaryMode,
  normalizeJigsawBoundaryMode,
} from "../games/jigsaw/boundaryContours";
import { normalizeJigsawCutStyle } from "../games/jigsaw/cutStyle";
import { normalizeJigsawSpecialPiecesMode } from "../games/jigsaw/specialPieces";
import type { JigsawSizeSelection } from "../games/jigsaw/size";
import { getDailyPuzzleSeedForProfile } from "../games/shared/daily";
import { normalizeSolitaireVariation } from "../games/solitaire/variation";
import { normalizeSudokuVariation } from "../games/sudoku/variation";
import type { GenerationIdentity, GenerationRuntimeSettings } from "./generationIdentity";
import type { PuzzleProvenance } from "./puzzleProvenance";

export type GenerationSettings = Partial<
  Pick<
    PuzzleGenerationRequest,
    | "seed"
    | "width"
    | "height"
    | "difficulty"
    | "wordSearchTheme"
    | "requireUniqueSolution"
    | "sudokuVariation"
    | "solitaireVariation"
    | "imageId"
    | "jigsawCutStyle"
    | "jigsawBoundaryMode"
    | "jigsawSpecialPiecesMode"
  >
> & {
  jigsawSizeSelection?: JigsawSizeSelection;
  provenance?: PuzzleProvenance | null;
};

export type NextPuzzleDraft = {
  wordSearchTheme?: GenerationIdentity["wordSearchTheme"];
  width: number;
  height: number;
  difficulty: PuzzleDifficulty;
  requireUniqueSolution: boolean;
  sudokuVariation: SudokuVariation;
  solitaireVariation: SolitaireVariation;
  imageId?: string;
  jigsawSizeSelection?: JigsawSizeSelection;
  jigsawCutStyle?: GenerationIdentity["jigsawCutStyle"];
  jigsawBoundaryMode?: GenerationIdentity["jigsawBoundaryMode"];
  jigsawSpecialPiecesMode?: GenerationIdentity["jigsawSpecialPiecesMode"];
};

type ResolveGenerationIdentityInput = {
  puzzleId: PuzzleId;
  currentPuzzle: GeneratedPuzzle | null;
  runtimeSettings: GenerationRuntimeSettings;
  settings?: GenerationSettings;
  makeSeed: () => string;
};

const normalizeDimension = (value: number | undefined, minimum: number, maximum: number, fallback: number) => {
  const numericValue = Number.isFinite(value) ? Math.round(Number(value)) : fallback;
  return Math.min(maximum, Math.max(minimum, numericValue));
};

export const resolveGenerationIdentity = ({
  puzzleId,
  currentPuzzle,
  runtimeSettings,
  settings = {},
  makeSeed,
}: ResolveGenerationIdentityInput): GenerationIdentity => {
  const definition = getPuzzleDefinition(puzzleId);
  const explicitSeed = typeof settings.seed === "string" ? settings.seed.trim() : null;
  const requestedSeed = (explicitSeed ?? runtimeSettings.seed.trim()) || currentPuzzle?.seed || makeSeed();
  const sudokuVariation = normalizeSudokuVariation(
    settings.sudokuVariation ??
      (currentPuzzle?.puzzleId === "sudoku" ? currentPuzzle.sudokuVariation : undefined) ??
      runtimeSettings.sudokuVariation,
  );
  let width = normalizeDimension(
    settings.width ?? runtimeSettings.width,
    definition.minWidth,
    definition.maxWidth,
    definition.defaultWidth,
  );
  let height = normalizeDimension(
    settings.height ?? runtimeSettings.height,
    definition.minHeight,
    definition.maxHeight,
    definition.defaultHeight,
  );
  const difficulty = settings.difficulty ?? runtimeSettings.difficulty;
  const wordSearchTheme = puzzleId === "word-search"
    ? settings.wordSearchTheme ?? (currentPuzzle?.kind === "word-search" ? currentPuzzle.theme : undefined) ?? runtimeSettings.wordSearchTheme ?? defaultWordSearchTheme
    : undefined;
  if (puzzleId === "word-search") {
    if (!isWordSearchTheme(wordSearchTheme)) throw new Error("Unknown Word Search theme.");
    width = height = wordSearchProfiles[difficulty].size;
  }
  if (puzzleId === "calcudoku") width = height = calcudokuProfiles[difficulty].size;
  if (puzzleId === "minesweeper") ({ width, height } = minesweeperProfiles[difficulty]);
  const requireUniqueSolution = puzzleId === "calcudoku" || (puzzleId === "slitherlink" || puzzleId === "logic-grid") ? true : typeof settings.requireUniqueSolution === "boolean"
    ? settings.requireUniqueSolution
    : runtimeSettings.requireUniqueSolution;
  const solitaireVariation = normalizeSolitaireVariation(
    settings.solitaireVariation ??
      (currentPuzzle?.kind === "cards" ? currentPuzzle.solitaireVariation : undefined) ??
      runtimeSettings.solitaireVariation,
  );
  const currentImageId =
    currentPuzzle?.kind === "tiles" && currentPuzzle.puzzleId === puzzleId && currentPuzzle.asset.kind === "image"
      ? currentPuzzle.asset.id
      : undefined;
  const requestedImageId = settings.imageId ?? currentImageId;
  const imageId = isImageBackedPuzzleId(puzzleId)
    ? getPuzzleImageAsset(requestedImageId, puzzleId).id
    : requestedImageId;
  const currentJigsawCutStyle =
    currentPuzzle?.kind === "tiles" && currentPuzzle.puzzleId === "jigsaw"
      ? currentPuzzle.edgeModel.cutStyle
      : undefined;
  const jigsawCutStyle = puzzleId === "jigsaw"
    ? normalizeJigsawCutStyle(
        settings.jigsawCutStyle ??
          currentJigsawCutStyle ??
          runtimeSettings.jigsawCutStyle,
      )
    : undefined;
  const currentJigsawBoundaryMode =
    currentPuzzle?.kind === "tiles" && currentPuzzle.puzzleId === "jigsaw"
      ? getJigsawBoundaryMode(currentPuzzle.tiles)
      : undefined;
  const jigsawBoundaryMode = puzzleId === "jigsaw"
    ? normalizeJigsawBoundaryMode(
        settings.jigsawBoundaryMode ??
          currentJigsawBoundaryMode ??
          runtimeSettings.jigsawBoundaryMode,
      )
    : undefined;
  const currentJigsawSpecialPiecesMode =
    currentPuzzle?.kind === "tiles" && currentPuzzle.puzzleId === "jigsaw"
      ? currentPuzzle.specialPiecesMode
      : undefined;
  const jigsawSpecialPiecesMode = puzzleId === "jigsaw"
    ? normalizeJigsawSpecialPiecesMode(
        settings.jigsawSpecialPiecesMode ??
          currentJigsawSpecialPiecesMode ??
          runtimeSettings.jigsawSpecialPiecesMode,
      )
    : undefined;
  const provenance = settings.provenance === null ? undefined : settings.provenance;
  const seed = provenance?.source === "daily" && explicitSeed === null
    ? getDailyPuzzleSeedForProfile(puzzleId, provenance.dateStamp, {
        width,
        height,
        difficulty,
        requireUniqueSolution,
        sudokuVariation,
        wordSearchTheme,
      })
    : requestedSeed;

  return {
    puzzleId,
    seed,
    wordSearchTheme,
    width,
    height,
    difficulty,
    requireUniqueSolution,
    sudokuVariation,
    solitaireVariation,
    imageId,
    jigsawCutStyle,
    jigsawBoundaryMode,
    jigsawSpecialPiecesMode,
    provenance,
  };
};


