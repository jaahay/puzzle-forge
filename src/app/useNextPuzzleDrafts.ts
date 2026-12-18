import { defaultWordSearchTheme } from "../games/wordSearch/themes";
import { calcudokuProfiles } from "../games/calcudoku/profiles";
import { minesweeperProfiles } from "../games/minesweeper/rules";
import { wordSearchProfiles } from "../games/wordSearch/model";
import { useRef, useState } from "preact/hooks";
import { getPuzzleDefinition } from "../catalog/puzzleCatalog";
import type { GeneratedPuzzle, PuzzleId } from "../catalog/types";
import {
  getPuzzleImageAsset,
  getSurprisePuzzleImageAsset,
  isImageBackedPuzzleId,
} from "../games/imageAssets";
import {
  defaultJigsawBoundaryMode,
  getJigsawBoundaryMode,
  normalizeJigsawBoundaryMode,
} from "../games/jigsaw/boundaryContours";
import {
  defaultJigsawCutStyle,
  normalizeJigsawCutStyle,
} from "../games/jigsaw/cutStyle";
import {
  defaultJigsawSpecialPiecesMode,
  normalizeJigsawSpecialPiecesMode,
} from "../games/jigsaw/specialPieces";
import {
  getJigsawSizePresetForDimensions,
  jigsawCustomSizeSelection,
  resolveJigsawSizeDimensions,
} from "../games/jigsaw/size";
import { defaultSolitaireVariation, normalizeSolitaireVariation } from "../games/solitaire/variation";
import { defaultSudokuVariation, normalizeSudokuVariation } from "../games/sudoku/variation";
import type { GenerationSettings, NextPuzzleDraft } from "./generationSettings";
import type { GenerationRuntimeSettings } from "./generationIdentity";
import {
  loadNextPuzzleDraftCache,
  saveNextPuzzleDraftCache,
  type NextPuzzleDraftCache,
} from "./nextPuzzleDraftPersistence";
import { defaultPuzzleDifficulty } from "./runtime";

type BuildNextPuzzleDraftInput = {
  puzzleId: PuzzleId;
  selectedPuzzleId: PuzzleId;
  currentPuzzle: GeneratedPuzzle | null;
  runtimeSettings: GenerationRuntimeSettings;
};

export const buildNextPuzzleDraft = ({
  puzzleId,
  selectedPuzzleId,
  currentPuzzle,
  runtimeSettings,
}: BuildNextPuzzleDraftInput): NextPuzzleDraft => {
  const definition = getPuzzleDefinition(puzzleId);
  const puzzle = currentPuzzle?.puzzleId === puzzleId ? currentPuzzle : null;
  const cards = puzzle?.kind === "cards" ? puzzle : null;
  const imageId = puzzle?.kind === "tiles" && puzzle.asset.kind === "image" ? puzzle.asset.id : undefined;
  const useRuntimeFallback = puzzleId === selectedPuzzleId;
  const difficulty = puzzle?.difficulty ?? (useRuntimeFallback ? runtimeSettings.difficulty : defaultPuzzleDifficulty);
  const width = puzzleId === "calcudoku" ? calcudokuProfiles[difficulty].size : puzzleId === "minesweeper" ? minesweeperProfiles[difficulty].width : puzzleId === "word-search" ? wordSearchProfiles[difficulty].size : puzzle?.width ?? (useRuntimeFallback ? runtimeSettings.width : definition.defaultWidth);
  const height = puzzleId === "calcudoku" ? calcudokuProfiles[difficulty].size : puzzleId === "minesweeper" ? minesweeperProfiles[difficulty].height : puzzleId === "word-search" ? width : puzzle?.height ?? (useRuntimeFallback ? runtimeSettings.height : definition.defaultHeight);
  const jigsawSizeSelection = puzzleId === "jigsaw"
    ? getJigsawSizePresetForDimensions(getPuzzleImageAsset(imageId, "jigsaw"), width, height) ?? jigsawCustomSizeSelection
    : undefined;
  const jigsawCutStyle = puzzleId === "jigsaw"
    ? normalizeJigsawCutStyle(
        puzzle?.kind === "tiles" && puzzle.puzzleId === "jigsaw"
          ? puzzle.edgeModel.cutStyle
          : useRuntimeFallback
            ? runtimeSettings.jigsawCutStyle
            : defaultJigsawCutStyle,
      )
    : undefined;
  const jigsawBoundaryMode = puzzleId === "jigsaw"
    ? normalizeJigsawBoundaryMode(
        puzzle?.kind === "tiles" && puzzle.puzzleId === "jigsaw"
          ? getJigsawBoundaryMode(puzzle.tiles)
          : useRuntimeFallback
            ? runtimeSettings.jigsawBoundaryMode
            : defaultJigsawBoundaryMode,
      )
    : undefined;
  const jigsawSpecialPiecesMode = puzzleId === "jigsaw"
    ? normalizeJigsawSpecialPiecesMode(
        puzzle?.kind === "tiles" && puzzle.puzzleId === "jigsaw"
          ? puzzle.specialPiecesMode
          : useRuntimeFallback
            ? runtimeSettings.jigsawSpecialPiecesMode
            : defaultJigsawSpecialPiecesMode,
      )
    : undefined;

  return {
    width,
    height,
    difficulty,
    ...(puzzleId === "word-search" ? { wordSearchTheme: puzzle?.kind === "word-search" ? puzzle.theme : (useRuntimeFallback ? runtimeSettings.wordSearchTheme : undefined) ?? defaultWordSearchTheme } : {}),
    requireUniqueSolution: puzzleId === "calcudoku" || (puzzleId === "slitherlink" || puzzleId === "logic-grid") ? true : puzzle?.uniqueSolution ?? (useRuntimeFallback ? runtimeSettings.requireUniqueSolution : true),
    sudokuVariation:
      puzzle?.puzzleId === "sudoku"
        ? normalizeSudokuVariation(puzzle.sudokuVariation)
        : useRuntimeFallback
          ? normalizeSudokuVariation(runtimeSettings.sudokuVariation)
          : defaultSudokuVariation,
    solitaireVariation:
      cards?.puzzleId === "klondike-solitaire"
        ? normalizeSolitaireVariation(cards.solitaireVariation)
        : useRuntimeFallback
          ? normalizeSolitaireVariation(runtimeSettings.solitaireVariation)
          : defaultSolitaireVariation,
    ...(imageId ? { imageId } : {}),
    ...(jigsawSizeSelection ? { jigsawSizeSelection } : {}),
    ...(jigsawCutStyle ? { jigsawCutStyle } : {}),
    ...(jigsawBoundaryMode ? { jigsawBoundaryMode } : {}),
    ...(jigsawSpecialPiecesMode ? { jigsawSpecialPiecesMode } : {}),
  };
};

export const randomizeNextPuzzleArtwork = (
  puzzleId: PuzzleId,
  draft: NextPuzzleDraft,
  randomValue = Math.random(),
): NextPuzzleDraft => {
  if (!isImageBackedPuzzleId(puzzleId)) return draft;

  const currentImageId = getPuzzleImageAsset(draft.imageId, puzzleId).id;
  const asset = getSurprisePuzzleImageAsset(puzzleId, currentImageId, randomValue);
  if (puzzleId !== "jigsaw") {
    return { ...draft, imageId: asset.id };
  }

  const sizeSelection = draft.jigsawSizeSelection ?? jigsawCustomSizeSelection;
  if (sizeSelection === jigsawCustomSizeSelection) {
    return { ...draft, imageId: asset.id };
  }

  const dimensions = resolveJigsawSizeDimensions(asset, sizeSelection);
  return {
    ...draft,
    imageId: asset.id,
    width: dimensions.width,
    height: dimensions.height,
  };
};

export const applyNextPuzzleDraftSettings = (
  base: NextPuzzleDraft,
  settings: GenerationSettings,
): NextPuzzleDraft => ({
  width: base.wordSearchTheme !== undefined ? wordSearchProfiles[settings.difficulty ?? base.difficulty].size : Number.isFinite(settings.width) ? Number(settings.width) : base.width,
  height: base.wordSearchTheme !== undefined ? wordSearchProfiles[settings.difficulty ?? base.difficulty].size : Number.isFinite(settings.height) ? Number(settings.height) : base.height,
  ...(base.wordSearchTheme !== undefined ? { wordSearchTheme: settings.wordSearchTheme ?? base.wordSearchTheme } : {}),
  difficulty: settings.difficulty ?? base.difficulty,
  requireUniqueSolution:
    typeof settings.requireUniqueSolution === "boolean"
      ? settings.requireUniqueSolution
      : base.requireUniqueSolution,
  sudokuVariation: settings.sudokuVariation
    ? normalizeSudokuVariation(settings.sudokuVariation)
    : base.sudokuVariation,
  solitaireVariation: settings.solitaireVariation
    ? normalizeSolitaireVariation(settings.solitaireVariation)
    : base.solitaireVariation,
  imageId: settings.imageId ?? base.imageId,
  jigsawSizeSelection: settings.jigsawSizeSelection ?? base.jigsawSizeSelection,
  jigsawCutStyle: settings.jigsawCutStyle ?? base.jigsawCutStyle,
  jigsawBoundaryMode: settings.jigsawBoundaryMode ?? base.jigsawBoundaryMode,
  jigsawSpecialPiecesMode:
    settings.jigsawSpecialPiecesMode ?? base.jigsawSpecialPiecesMode,
});

type UseNextPuzzleDraftsInput = {
  selectedPuzzleId: PuzzleId;
  puzzle: GeneratedPuzzle | null;
  runtimeSettings: GenerationRuntimeSettings;
};

export const useNextPuzzleDrafts = ({
  selectedPuzzleId,
  puzzle,
  runtimeSettings,
}: UseNextPuzzleDraftsInput) => {
  const [drafts, setDrafts] = useState<NextPuzzleDraftCache>(loadNextPuzzleDraftCache);
  const draftsRef = useRef(drafts);
  const [seedLoadInputs, setSeedLoadInputs] = useState<Partial<Record<PuzzleId, string>>>({});
  draftsRef.current = drafts;

  const makeDraft = (puzzleId: PuzzleId) =>
    buildNextPuzzleDraft({
      puzzleId,
      selectedPuzzleId,
      currentPuzzle: puzzle,
      runtimeSettings,
    });

  const updateDrafts = (updater: (current: NextPuzzleDraftCache) => NextPuzzleDraftCache) => {
    const next = updater(draftsRef.current);
    draftsRef.current = next;
    setDrafts(next);
    saveNextPuzzleDraftCache(next);
  };

  const nextPuzzleDraft = drafts[selectedPuzzleId] ?? makeDraft(selectedPuzzleId);
  const seedLoadInput = seedLoadInputs[selectedPuzzleId] ?? "";

  const getRememberedNextPuzzleDraft = (puzzleId: PuzzleId) => draftsRef.current[puzzleId] ?? null;

  const updateNextPuzzleDraft = (settings: GenerationSettings) => {
    updateDrafts((current) => {
      const base = current[selectedPuzzleId] ?? makeDraft(selectedPuzzleId);
      const next = applyNextPuzzleDraftSettings(base, settings);
      if (selectedPuzzleId === "calcudoku") {
        next.width = next.height = calcudokuProfiles[next.difficulty].size;
        next.requireUniqueSolution = true;
      }
      if ((selectedPuzzleId === "slitherlink" || selectedPuzzleId === "logic-grid")) next.requireUniqueSolution = true;
      return { ...current, [selectedPuzzleId]: next };
    });
  };

  const updateSeedLoadInput = (seed: string) => {
    setSeedLoadInputs((current) => ({ ...current, [selectedPuzzleId]: seed }));
  };

  const rememberNextPuzzleDraft = () => {
    updateDrafts((current) =>
      !current[selectedPuzzleId]
        ? { ...current, [selectedPuzzleId]: nextPuzzleDraft }
        : current,
    );
  };

  return {
    nextPuzzleDraft,
    seedLoadInput,
    getRememberedNextPuzzleDraft,
    updateNextPuzzleDraft,
    updateSeedLoadInput,
    rememberNextPuzzleDraft,
  };
};


