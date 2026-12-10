import { describe, expect, it, vi } from "vitest";
import type { PuzzleGenerationRequest, PuzzleGenerationResponse } from "../catalog/types";
import { getPuzzleDefinition } from "../catalog/puzzleCatalog";
import { defaultSolitaireVariation } from "../games/solitaire/variation";
import {
  createPuzzleGenerationLifecycle,
  type PuzzleGenerationWorker,
  makeInitialPuzzleGenerationOptions,
  makeMissingPuzzleGenerationOptions,
  shouldAcceptGenerationResponse,
  shouldRecoverMissingPuzzleSurface,
} from "./usePuzzleGeneration";

describe("generation response ownership", () => {
  it("accepts only the response for the active request", () => {
    expect(shouldAcceptGenerationResponse("request-2", "request-2")).toBe(true);
    expect(shouldAcceptGenerationResponse("request-2", "request-1")).toBe(false);
  });

  it("rejects every late response after the active request is cancelled", () => {
    expect(shouldAcceptGenerationResponse(null, "request-2")).toBe(false);
  });

  it("does not start fallback recovery while a restore generation request is already active", () => {
    const startupSurface = {
      hasSelectedPuzzle: true,
      isHomeSelected: false,
      isGenerating: false,
      hasPuzzle: false,
      selectedPuzzleIsGeneratable: true,
    };

    expect(shouldRecoverMissingPuzzleSurface(startupSurface)).toBe(true);
    expect(shouldRecoverMissingPuzzleSurface({
      ...startupSurface,
      hasActiveGenerationRequest: true,
    })).toBe(false);
  });
});

describe("generation worker lifecycle", () => {
  const request = (requestId: string, puzzleId: PuzzleGenerationRequest["puzzleId"] = "crossword"): PuzzleGenerationRequest =>
    ({ requestId, puzzleId, seed: "test", width: 15, height: 15 });

  const setup = () => {
    const workers: (PuzzleGenerationWorker & { postMessage: ReturnType<typeof vi.fn>; terminate: ReturnType<typeof vi.fn> })[] = [];
    const onGenerating = vi.fn();
    const onResponse = vi.fn();
    const onError = vi.fn();
    const lifecycle = createPuzzleGenerationLifecycle(() => {
      const worker = { postMessage: vi.fn(), terminate: vi.fn(),
        onmessage: null, onerror: null, onmessageerror: null };
      workers.push(worker);
      return worker;
    }, onGenerating, onResponse, onError);
    return { lifecycle, workers, onGenerating, onResponse, onError };
  };
  const message = (response: PuzzleGenerationResponse) =>
    ({ data: response } as MessageEvent<PuzzleGenerationResponse>);

  it("terminates abandoned computation and rejects callbacks from its worker after supersession", async () => {
    const { lifecycle, workers, onResponse, onError } = setup();
    const first = request("first");
    await lifecycle.start(first, undefined, () => first);
    const old = workers[0];
    const lateMessage = old.onmessage!;
    const lateError = old.onerror!;
    const second = request("second", "sudoku");
    await lifecycle.start(second, undefined, () => second);
    expect(old.terminate).toHaveBeenCalledOnce();
    expect(old.onmessage).toBeNull();
    expect(workers[1].postMessage).toHaveBeenCalledWith(second);
    lateMessage(message({ requestId: "first", error: "obsolete" }));
    lateError({ message: "obsolete", preventDefault: vi.fn() } as unknown as ErrorEvent);
    expect(onResponse).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(lifecycle.hasActiveRequest()).toBe(true);
    lifecycle.cancel();
    expect(workers[1].terminate).toHaveBeenCalledOnce();
    expect(lifecycle.hasActiveRequest()).toBe(false);
  });

  it("reuses the idle worker after a completed request and never publishes an unrelated response", async () => {
    const { lifecycle, workers, onResponse, onGenerating } = setup();
    const first = request("first");
    const provenance = { source: "daily" as const, dateStamp: "2026-12-09" };
    await lifecycle.start(first, provenance, () => first);
    const worker = workers[0];
    const response: PuzzleGenerationResponse = { requestId: "first", error: "No fill within allowance" };
    worker.onmessage!(message({ requestId: "unrelated", error: "wrong request" }));
    expect(lifecycle.hasActiveRequest()).toBe(true);
    expect(onResponse).not.toHaveBeenCalled();
    worker.onmessage!(message(response));
    expect(onResponse).toHaveBeenCalledWith(response, provenance);
    expect(onGenerating).toHaveBeenLastCalledWith(false);
    expect(lifecycle.hasActiveRequest()).toBe(false);
    lifecycle.cancel();
    const second = request("second");
    await lifecycle.start(second, undefined, () => second);
    expect(workers).toHaveLength(1);
    expect(worker.terminate).not.toHaveBeenCalled();
    expect(worker.postMessage).toHaveBeenLastCalledWith(second);
    lifecycle.dispose();
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it("ignores obsolete asynchronous preparation without discarding an idle worker", async () => {
    const { lifecycle, workers, onResponse, onError } = setup();
    const first = request("first");
    await lifecycle.start(first, undefined, () => first);
    workers[0].onmessage!(message({ requestId: "first", error: "completed" }));
    let rejectPreparation!: (reason: Error) => void;
    const old = request("preparing", "word-guess");
    const pending = lifecycle.start(old, undefined, () => new Promise((_, reject) => { rejectPreparation = reject; }));
    await Promise.resolve();
    lifecycle.cancel();
    const next = request("next");
    await lifecycle.start(next, undefined, () => next);
    rejectPreparation(new Error("obsolete fetch"));
    await pending;
    expect(workers).toHaveLength(1);
    expect(workers[0].postMessage).toHaveBeenCalledTimes(2);
    expect(workers[0].postMessage).toHaveBeenLastCalledWith(next);
    expect(workers[0].terminate).not.toHaveBeenCalled();
    expect(onResponse).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
    expect(lifecycle.hasActiveRequest()).toBe(true);
    lifecycle.dispose();
  });

  it("does not dispatch a request cancelled before preparation starts or after unmount", async () => {
    const { lifecycle, workers, onError } = setup();
    const first = request("first");
    const prepare = vi.fn(() => first);
    const pending = lifecycle.start(first, undefined, prepare);
    lifecycle.cancel();
    await pending;
    expect(prepare).not.toHaveBeenCalled();
    let resolvePreparation!: (value: PuzzleGenerationRequest) => void;
    const second = request("second");
    const preparing = lifecycle.start(second, undefined, () => new Promise(resolve => { resolvePreparation = resolve; }));
    await Promise.resolve();
    lifecycle.dispose();
    resolvePreparation(second);
    await preparing;
    expect(workers).toHaveLength(0);
    expect(onError).not.toHaveBeenCalled();
    expect(lifecycle.hasActiveRequest()).toBe(false);
  });

  it("recovers from worker failures and reports a current preparation failure once", async () => {
    const { lifecycle, workers, onError, onGenerating } = setup();
    const first = request("first");
    await lifecycle.start(first, undefined, () => first);
    const worker = workers[0];
    const preventDefault = vi.fn();
    worker.onerror!({ message: "worker crashed", preventDefault } as unknown as ErrorEvent);
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(onError).toHaveBeenCalledWith("worker crashed");
    expect(onGenerating).toHaveBeenLastCalledWith(false);
    const second = request("second");
    await lifecycle.start(second, undefined, () => { throw new Error("bank failed"); });
    expect(onError).toHaveBeenLastCalledWith("bank failed");
    expect(lifecycle.hasActiveRequest()).toBe(false);
    await lifecycle.start(second, undefined, () => second);
    expect(workers).toHaveLength(2);
    workers[1].onmessageerror!({} as MessageEvent);
    expect(onError).toHaveBeenLastCalledWith("Could not read the puzzle generation response.");
    expect(workers[1].terminate).toHaveBeenCalledOnce();
    expect(lifecycle.hasActiveRequest()).toBe(false);
  });
});

describe("initial puzzle generation", () => {
  it("uses puzzle defaults instead of inheriting settings from another puzzle type", () => {
    expect(makeInitialPuzzleGenerationOptions({ puzzleId: "nonogram", makeSeed: () => "fresh" })).toEqual({
      puzzleId: "nonogram",
      seed: "fresh",
      width: 8,
      height: 8,
      difficulty: "Medium",
      requireUniqueSolution: true,
      sudokuVariation: undefined,
      solitaireVariation: undefined,
      imageId: undefined,
      jigsawCutStyle: undefined,
      jigsawBoundaryMode: undefined,
      jigsawSpecialPiecesMode: undefined,
    });
  });

  it("applies type-specific defaults only to the type that owns them", () => {
    expect(makeInitialPuzzleGenerationOptions({ puzzleId: "sudoku", makeSeed: () => "sudoku" })).toMatchObject({
      difficulty: "Medium",
      requireUniqueSolution: true,
      sudokuVariation: "classic",
      solitaireVariation: undefined,
    });
    expect(makeInitialPuzzleGenerationOptions({ puzzleId: "klondike-solitaire", makeSeed: () => "cards" })).toMatchObject({
      difficulty: "Medium",
      requireUniqueSolution: true,
      sudokuVariation: undefined,
      solitaireVariation: defaultSolitaireVariation,
    });
  });

  it("uses remembered per-puzzle preferences without reusing the old seed", () => {
    const rememberedDraft = {
      width: 9,
      height: 9,
      difficulty: "Hard" as const,
      requireUniqueSolution: true,
      sudokuVariation: "zero-killer" as const,
      solitaireVariation: defaultSolitaireVariation,
    };

    expect(makeInitialPuzzleGenerationOptions({
      puzzleId: "sudoku",
      makeSeed: () => "fresh-zero-killer",
      rememberedDraft,
    })).toMatchObject({
      seed: "fresh-zero-killer",
      difficulty: "Hard",
      sudokuVariation: "zero-killer",
    });
  });

  it("restores image-backed dimensions and artwork preferences with a fresh seed", () => {
    const rememberedDraft = {
      width: 6,
      height: 5,
      difficulty: "Medium" as const,
      requireUniqueSolution: true,
      sudokuVariation: "classic" as const,
      solitaireVariation: defaultSolitaireVariation,
      imageId: "great-wave",
      jigsawCutStyle: "eclectic" as const,
      jigsawBoundaryMode: "contoured" as const,
      jigsawSpecialPiecesMode: "always" as const,
    };

    expect(makeInitialPuzzleGenerationOptions({
      puzzleId: "jigsaw",
      makeSeed: () => "fresh-jigsaw",
      rememberedDraft,
    })).toMatchObject({
      seed: "fresh-jigsaw",
      width: 6,
      height: 5,
      imageId: "great-wave",
      jigsawCutStyle: "eclectic",
      jigsawBoundaryMode: "contoured",
      jigsawSpecialPiecesMode: "always",
    });
  });

  it("preserves Jigsaw cut, boundary, and Special pieces settings during missing-surface recovery", () => {
    const selectedDefinition = getPuzzleDefinition("jigsaw");

    expect(makeMissingPuzzleGenerationOptions({
      selectedPuzzleId: "jigsaw",
      selectedDefinition,
      seed: "recover-jigsaw",
      width: 6,
      height: 5,
      difficulty: "Medium",
      requireUniqueSolution: true,
      sudokuVariation: "classic",
      solitaireVariation: defaultSolitaireVariation,
      jigsawCutStyle: "eclectic",
      jigsawBoundaryMode: "contoured",
      jigsawSpecialPiecesMode: "off",
      makeSeed: () => "fallback",
    })).toMatchObject({
      puzzleId: "jigsaw",
      seed: "recover-jigsaw",
      width: 6,
      height: 5,
      jigsawCutStyle: "eclectic",
      jigsawBoundaryMode: "contoured",
      jigsawSpecialPiecesMode: "off",
    });
  });

  it("clamps malformed remembered dimensions to supported puzzle bounds", () => {
    const rememberedDraft = {
      width: 100,
      height: -4,
      difficulty: "Medium" as const,
      requireUniqueSolution: true,
      sudokuVariation: "classic" as const,
      solitaireVariation: defaultSolitaireVariation,
    };

    expect(makeInitialPuzzleGenerationOptions({
      puzzleId: "nonogram",
      makeSeed: () => "bounded",
      rememberedDraft,
    })).toMatchObject({ width: 12, height: 5 });
  });
});
