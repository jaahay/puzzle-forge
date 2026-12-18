import { defaultWordSearchTheme, type WordSearchTheme } from "../games/wordSearch/themes";
import { calcudokuProfiles } from "../games/calcudoku/profiles";
import { minesweeperProfiles } from "../games/minesweeper/rules";
import { wordSearchProfiles } from "../games/wordSearch/model";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { getPuzzleDefinition, isGeneratable } from "../catalog/puzzleCatalog";
import type {
  GeneratedPuzzle,
  JigsawBoundaryMode,
  JigsawCutStyle,
  JigsawSpecialPiecesMode,
  PuzzleDefinition,
  PuzzleDifficulty,
  PuzzleGenerationRequest,
  PuzzleGenerationResponse,
  PuzzleGenerationWorkerRequest,
  PuzzleId,
  SolitaireVariation,
  SudokuVariation,
} from "../catalog/types";
import { isImageBackedPuzzleId } from "../games/imageAssets";
import { defaultJigsawBoundaryMode } from "../games/jigsaw/boundaryContours";
import { defaultJigsawCutStyle } from "../games/jigsaw/cutStyle";
import { defaultJigsawSpecialPiecesMode } from "../games/jigsaw/specialPieces";
import { defaultSolitaireVariation } from "../games/solitaire/variation";
import { defaultSudokuVariation, normalizeSudokuVariation } from "../games/sudoku/variation";
import { loadWordGuessBank } from "../games/wordGuess/words";
import type { NextPuzzleDraft } from "./generationSettings";
import { withPuzzleProvenance, type PuzzleProvenance } from "./puzzleProvenance";
import { defaultPuzzleDifficulty, makeRequestId } from "./runtime";

export type BeginGenerationOptions = Partial<Omit<PuzzleGenerationRequest, "requestId">> & {
  provenance?: PuzzleProvenance;
};

export type PuzzleGenerationDefaults = {
  selectedPuzzleId: PuzzleId;
  seed: string;
  width: number;
  height: number;
  difficulty: PuzzleDifficulty;
  requireUniqueSolution: boolean;
  sudokuVariation?: SudokuVariation;
};

type MissingPuzzleSurfaceState = {
  hasSelectedPuzzle: boolean;
  isHomeSelected: boolean;
  isGenerating: boolean;
  hasActiveGenerationRequest?: boolean;
  hasPuzzle: boolean;
  selectedPuzzleIsGeneratable: boolean;
};

type MissingPuzzleGenerationInput = {
  selectedPuzzleId: PuzzleId;
  selectedDefinition: PuzzleDefinition;
  seed: string;
  width?: number;
  height?: number;
  difficulty: PuzzleDifficulty;
  requireUniqueSolution: boolean;
  sudokuVariation: SudokuVariation;
  solitaireVariation: SolitaireVariation;
  wordSearchTheme?: WordSearchTheme;
  jigsawCutStyle?: JigsawCutStyle;
  jigsawBoundaryMode?: JigsawBoundaryMode;
  jigsawSpecialPiecesMode?: JigsawSpecialPiecesMode;
  makeSeed: () => string;
};

type InitialPuzzleGenerationInput = {
  puzzleId: PuzzleId;
  makeSeed: () => string;
  rememberedDraft?: NextPuzzleDraft | null;
};

export type BeginGenerationResult =
  | {
      kind: "planned";
      puzzleId: PuzzleId;
      title: string;
    }
  | {
      kind: "started";
      request: PuzzleGenerationRequest;
      title: string;
    };

const normalizeDimension = (value: number | undefined, minimum: number, maximum: number, fallback: number) => {
  const numericValue = Number.isFinite(value) ? Math.round(Number(value)) : fallback;
  return Math.min(maximum, Math.max(minimum, numericValue));
};

export const shouldRecoverMissingPuzzleSurface = ({
  hasSelectedPuzzle,
  isHomeSelected,
  isGenerating,
  hasActiveGenerationRequest = false,
  hasPuzzle,
  selectedPuzzleIsGeneratable,
}: MissingPuzzleSurfaceState) =>
  hasSelectedPuzzle &&
  !isHomeSelected &&
  !isGenerating &&
  !hasActiveGenerationRequest &&
  !hasPuzzle &&
  selectedPuzzleIsGeneratable;

export const shouldAcceptGenerationResponse = (activeRequestId: string | null, responseRequestId: string) =>
  activeRequestId !== null && responseRequestId === activeRequestId;

export const makeInitialPuzzleGenerationOptions = ({
  puzzleId,
  makeSeed,
  rememberedDraft,
}: InitialPuzzleGenerationInput): BeginGenerationOptions => {
  const definition = getPuzzleDefinition(puzzleId);

  return {
    puzzleId,
    seed: makeSeed(),
    width: normalizeDimension(rememberedDraft?.width, definition.minWidth, definition.maxWidth, definition.defaultWidth),
    height: normalizeDimension(rememberedDraft?.height, definition.minHeight, definition.maxHeight, definition.defaultHeight),
    difficulty: rememberedDraft?.difficulty ?? defaultPuzzleDifficulty,
    ...(puzzleId === "word-search" ? { wordSearchTheme: rememberedDraft?.wordSearchTheme ?? defaultWordSearchTheme } : {}),
    requireUniqueSolution: rememberedDraft?.requireUniqueSolution ?? true,
    sudokuVariation: puzzleId === "sudoku"
      ? rememberedDraft?.sudokuVariation ?? defaultSudokuVariation
      : undefined,
    solitaireVariation: puzzleId === "klondike-solitaire"
      ? rememberedDraft?.solitaireVariation ?? defaultSolitaireVariation
      : undefined,
    imageId: isImageBackedPuzzleId(puzzleId) ? rememberedDraft?.imageId : undefined,
    jigsawCutStyle: puzzleId === "jigsaw"
      ? rememberedDraft?.jigsawCutStyle ?? defaultJigsawCutStyle
      : undefined,
    jigsawBoundaryMode: puzzleId === "jigsaw"
      ? rememberedDraft?.jigsawBoundaryMode ?? defaultJigsawBoundaryMode
      : undefined,
    jigsawSpecialPiecesMode: puzzleId === "jigsaw"
      ? rememberedDraft?.jigsawSpecialPiecesMode ?? defaultJigsawSpecialPiecesMode
      : undefined,
  };
};

export const makeMissingPuzzleGenerationOptions = ({
  selectedPuzzleId,
  selectedDefinition,
  seed,
  width,
  height,
  difficulty,
  requireUniqueSolution,
  sudokuVariation,
  solitaireVariation,
  wordSearchTheme,
  jigsawCutStyle,
  jigsawBoundaryMode,
  jigsawSpecialPiecesMode,
  makeSeed,
}: MissingPuzzleGenerationInput): BeginGenerationOptions => ({
  puzzleId: selectedPuzzleId,
  seed: seed.trim() || makeSeed(),
  width: normalizeDimension(width, selectedDefinition.minWidth, selectedDefinition.maxWidth, selectedDefinition.defaultWidth),
  height: normalizeDimension(height, selectedDefinition.minHeight, selectedDefinition.maxHeight, selectedDefinition.defaultHeight),
  difficulty,
  ...(selectedPuzzleId === "word-search" ? { wordSearchTheme: wordSearchTheme ?? defaultWordSearchTheme } : {}),
  requireUniqueSolution,
  sudokuVariation: selectedPuzzleId === "sudoku" ? sudokuVariation : undefined,
  solitaireVariation: selectedPuzzleId === "klondike-solitaire" ? solitaireVariation : undefined,
  jigsawCutStyle: selectedPuzzleId === "jigsaw" ? jigsawCutStyle : undefined,
  jigsawBoundaryMode: selectedPuzzleId === "jigsaw" ? jigsawBoundaryMode : undefined,
  jigsawSpecialPiecesMode:
    selectedPuzzleId === "jigsaw" ? jigsawSpecialPiecesMode : undefined,
});

// The shared worker is retained while idle, but synchronous generation
// cannot be interrupted by posting a cancellation message to that worker.
export type PuzzleGenerationWorker = {
  postMessage: (request: PuzzleGenerationWorkerRequest) => void;
  terminate: () => void;
  onmessage: ((event: MessageEvent<PuzzleGenerationResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  onmessageerror: ((event: MessageEvent) => void) | null;
};

export const createPuzzleGenerationLifecycle = (
  createWorker: () => PuzzleGenerationWorker,
  onGenerating: (generating: boolean) => void,
  onResponse: (response: PuzzleGenerationResponse, provenance?: PuzzleProvenance) => void,
  onError: (message: string) => void,
) => {
  type Job = {
    requestId: string;
    provenance?: PuzzleProvenance;
    worker?: PuzzleGenerationWorker;
  };
  let worker: PuzzleGenerationWorker | null = null;
  let active: Job | null = null;

  const retireWorker = () => {
    const previous = worker;
    worker = null;
    if (!previous) return;
    previous.onmessage = null;
    previous.onerror = null;
    previous.onmessageerror = null;
    previous.terminate();
  };

  const finish = () => {
    active = null;
    onGenerating(false);
  };

  const cancel = () => {
    const dispatched = Boolean(active?.worker);
    finish();
    // A request still preparing on the main thread has not occupied the
    // worker; keep an idle worker and its immutable caches in that case.
    if (dispatched) retireWorker();
  };

  const getWorker = () => {
    if (worker) return worker;
    const source = createWorker();
    worker = source;
    source.onmessage = event => {
      if (worker !== source || active?.worker !== source ||
          !shouldAcceptGenerationResponse(active.requestId, event.data.requestId)) return;
      const provenance = active.provenance;
      finish();
      onResponse(event.data, provenance);
    };
    const fail = (message: string) => {
      if (worker !== source) return;
      const owned = active?.worker === source;
      retireWorker();
      if (owned) {
        finish();
        onError(message);
      }
    };
    source.onerror = event => {
      if (worker !== source) return;
      event.preventDefault();
      fail(event.message || "Puzzle generation worker failed.");
    };
    source.onmessageerror = () => fail("Could not read the puzzle generation response.");
    return source;
  };

  const start = async (
    request: PuzzleGenerationRequest,
    provenance: PuzzleProvenance | undefined,
    prepare: () => PuzzleGenerationWorkerRequest | Promise<PuzzleGenerationWorkerRequest>,
  ) => {
    if (active) cancel();
    const job: Job = { requestId: request.requestId, provenance: provenance ? { ...provenance } : undefined };
    active = job;
    onGenerating(true);
    try {
      // Let the application establish its pending resource and recovery
      // state before dispatch or any synchronous preparation failure.
      await Promise.resolve();
      if (active !== job) return;
      const prepared = await prepare();
      if (active !== job) return;
      const source = getWorker();
      job.worker = source;
      source.postMessage(prepared);
    } catch (reason: unknown) {
      if (active !== job) return;
      cancel();
      onError(reason instanceof Error ? reason.message : "Could not prepare puzzle generation.");
    }
  };

  return {
    start,
    cancel,
    hasActiveRequest: () => active !== null,
    // Unmount invalidates pending preparation without updating UI state.
    dispose: () => { active = null; retireWorker(); },
  };
};

export const usePuzzleGeneration = (
  onGenerated: (puzzle: GeneratedPuzzle) => void,
  onError: (message: string) => void,
) => {
  const [isGenerating, setIsGenerating] = useState(false);
  const callbacks = useRef({ onGenerated, onError });
  callbacks.current = { onGenerated, onError };
  const lifecycle = useMemo(() => createPuzzleGenerationLifecycle(
    () => new Worker(new URL("../workers/puzzleWorker.ts", import.meta.url), { type: "module" }),
    setIsGenerating,
    (response, provenance) => {
      if ("error" in response) callbacks.current.onError(response.error);
      else callbacks.current.onGenerated(withPuzzleProvenance(response.puzzle, provenance));
    },
    message => callbacks.current.onError(message),
  ), []);
  useEffect(() => () => lifecycle.dispose(), [lifecycle]);

  const cancelGeneration = lifecycle.cancel;
  const hasActiveRequest = lifecycle.hasActiveRequest;

  const beginGeneration = (
    defaults: PuzzleGenerationDefaults,
    options: BeginGenerationOptions = {},
  ): BeginGenerationResult => {
    const puzzleId = options.puzzleId ?? defaults.selectedPuzzleId;
    const definition = getPuzzleDefinition(puzzleId);
    const seed = options.seed ?? defaults.seed;
    const width = normalizeDimension(options.width ?? defaults.width, definition.minWidth, definition.maxWidth, definition.defaultWidth);
    const height = normalizeDimension(options.height ?? defaults.height, definition.minHeight, definition.maxHeight, definition.defaultHeight);
    const difficulty = options.difficulty ?? defaults.difficulty;
    const requireUniqueSolution = puzzleId === "calcudoku" || (puzzleId === "slitherlink" || puzzleId === "logic-grid") ? true : options.requireUniqueSolution ?? defaults.requireUniqueSolution;
    const sudokuVariation = puzzleId === "sudoku" ? normalizeSudokuVariation(options.sudokuVariation ?? defaults.sudokuVariation ?? defaultSudokuVariation) : undefined;

    if (!isGeneratable(definition)) {
      cancelGeneration();
      return { kind: "planned", puzzleId, title: definition.title };
    }

    const request: PuzzleGenerationRequest = {
      requestId: makeRequestId(),
      puzzleId,
      seed,
      width: puzzleId === "calcudoku" ? calcudokuProfiles[difficulty].size : puzzleId === "word-search" ? wordSearchProfiles[difficulty].size : puzzleId === "minesweeper" ? minesweeperProfiles[difficulty].width : width,
      height: puzzleId === "calcudoku" ? calcudokuProfiles[difficulty].size : puzzleId === "word-search" ? wordSearchProfiles[difficulty].size : puzzleId === "minesweeper" ? minesweeperProfiles[difficulty].height : height,
      difficulty,
      ...(puzzleId === "word-search" ? { wordSearchTheme: options.wordSearchTheme ?? defaultWordSearchTheme } : {}),
      requireUniqueSolution,
      sudokuVariation,
      solitaireVariation: options.solitaireVariation,
      imageId: isImageBackedPuzzleId(puzzleId) ? options.imageId : undefined,
      jigsawCutStyle: puzzleId === "jigsaw"
        ? options.jigsawCutStyle ?? defaultJigsawCutStyle
        : undefined,
      jigsawBoundaryMode: puzzleId === "jigsaw"
        ? options.jigsawBoundaryMode ?? defaultJigsawBoundaryMode
        : undefined,
      jigsawSpecialPiecesMode: puzzleId === "jigsaw"
        ? options.jigsawSpecialPiecesMode ?? defaultJigsawSpecialPiecesMode
        : undefined,
    };

    void lifecycle.start(request, options.provenance, async () => {
      if (puzzleId === "word-guess") {
        const bank = await loadWordGuessBank(width);
        return { ...request, wordGuessAnswers: bank.answers };
      }
      return request;
    });

    return { kind: "started", request, title: definition.title };
  };

  return { isGenerating, beginGeneration, hasActiveRequest, cancelGeneration };
};


