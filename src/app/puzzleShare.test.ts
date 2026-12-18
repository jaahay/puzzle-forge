import { applyPegJump, legalPegJumps, pegCount, pegPosition } from "../games/pegSolitaire/rules";
import { readCrosswordTestBank } from "../games/crossword/testBank";
import { describe, expect, it, vi } from "vitest";
import { getPuzzleAvailability } from "../catalog/puzzleAvailability";
import { getPuzzleDefinition } from "../catalog/puzzleCatalog";
import type { PuzzleId } from "../catalog/types";
import { getPuzzleImageAsset, isImageBackedPuzzleId } from "../games/imageAssets";
import { defaultJigsawBoundaryMode } from "../games/jigsaw/boundaryContours";
import { defaultJigsawCutStyle } from "../games/jigsaw/cutStyle";
import { defaultJigsawSpecialPiecesMode } from "../games/jigsaw/specialPieces";
import { generatePuzzle } from "../games/registry";
import { defaultSolitaireVariation } from "../games/solitaire/variation";
import { defaultSudokuVariation } from "../games/sudoku/variation";
import { formatWordGuessShareText } from "../games/wordGuess/share";
import { prepareGridCells } from "../interactions/gridRules";
import type { GenerationIdentity } from "./generationIdentity";
import { withPuzzleProvenance } from "./puzzleProvenance";
import { decodeGenerationId, encodeGenerationId } from "./puzzleResourceIdentity";
import { parseAppRoute } from "./routes";
import { initialSolitaireStats } from "./session";
import {
  canUseNativePuzzleShare, copyPuzzleShare, formatPuzzleShareProgress,
  getPuzzleSharePreview, getPuzzleShareResource, makePuzzleSharePayload, sharePuzzleNatively, type PuzzleShareProgress,
} from "./puzzleShare";

const origin = "https://puzzle-forge.example";
const identityFor = (puzzleId: PuzzleId, overrides: Partial<GenerationIdentity> = {}): GenerationIdentity => {
  const def = getPuzzleDefinition(puzzleId);
  return {
    puzzleId,
    seed: "share-resource-seed",
    width: def.defaultWidth,
    height: def.defaultHeight,
    difficulty: "Medium",
    requireUniqueSolution: puzzleId === "slitherlink" || puzzleId === "logic-grid",
    sudokuVariation: defaultSudokuVariation,
    solitaireVariation: defaultSolitaireVariation,
    jigsawCutStyle: defaultJigsawCutStyle,
    jigsawBoundaryMode: defaultJigsawBoundaryMode,
    jigsawSpecialPiecesMode: defaultJigsawSpecialPiecesMode,
    imageId: isImageBackedPuzzleId(puzzleId) ? getPuzzleImageAsset(undefined, puzzleId).id : undefined,
    ...overrides,
  };
};
const generate = (identity: GenerationIdentity) =>
  withPuzzleProvenance(generatePuzzle(identity, identity.puzzleId === "word-guess" ? ["CRANE", "LEVEL"] : undefined, undefined,
    identity.puzzleId === "crossword" ? readCrosswordTestBank() : undefined), identity.provenance);
const emptyProgress = (): PuzzleShareProgress => ({
  gridCells: null, cardStacks: null, solitaireStats: initialSolitaireStats,
  imageTileRuntime: null, jigsawRuntime: null, wordSearchProgress: null,
});

describe("canonical puzzle sharing", () => {
  it("links every generatable family to its concrete generation identity", () => {
    const { generatablePuzzles } = getPuzzleAvailability();
    for (const definition of generatablePuzzles) {
      const identity = identityFor(definition.id);
      const puzzle = generate(identity);
      const generationId = encodeGenerationId(identity);
      const route = { kind: "resource" as const, puzzleId: definition.id, generationId };
      const resource = getPuzzleShareResource(route, puzzle, origin);
      expect(resource, definition.id).not.toBeNull();
      const url = new URL(resource!.url);
      expect(url.origin).toBe(origin);
      expect(url.search).toBe("");
      expect(url.hash).toBe("");
      expect(parseAppRoute(url.pathname, "")).toEqual(route);
      const invitation = makePuzzleSharePayload(resource!, "puzzle", "Private progress");
      expect(invitation.native.text).toBe(`${resource!.title} · Puzzle Forge\n${resource!.description}`);
      const size = `${puzzle.width} × ${puzzle.height}`;
      if (puzzle.kind === "crossword") {
        expect(resource!.title).toBe("Crossword");
        expect(resource!.description).toBe(`${size} · ${puzzle.entries.length} clues`);
      } else if (puzzle.kind === "word-search") {
        expect(resource!.description).toBe(`Mixed · Medium\n${size} · ${puzzle.targets.length} words`);
      } else if (puzzle.kind === "tiles") {
        expect(resource!.description).toBe(puzzle.puzzleId === "jigsaw"
          ? `${puzzle.asset.title}\n${puzzle.tiles.length} pieces · ${size}\nClassic cut · Flat edges`
          : `${puzzle.asset.title}\n${size}`);
      } else if (puzzle.kind === "cards") {
        expect(resource!.title).toBe("Solitaire");
        expect(resource!.description).toBe("Klondike · Draw 1\nUnlimited redeals · Top card only");
      } else if (puzzle.puzzleId === "minesweeper") {
        expect(resource!.description).toBe(`${size} · Medium · 18 mines`);
      } else if (puzzle.puzzleId === "peg-solitaire") {
        expect(resource!.description).toBe(`English board · ${pegCount(puzzle.cells)} starting pegs`);
      } else if (puzzle.puzzleId === "word-guess") {
        expect(resource!.description).toBe("5 letters · 6 guesses");
      } else if (puzzle.puzzleId === "sudoku") {
        expect(resource!.description).toBe("9 × 9 · Classic · Medium");
      } else if (puzzle.puzzleId === "nonogram") {
        expect(resource!.description).toBe(`${size} · Medium\nUniqueness not required`);
      } else {
        expect(resource!.description).toBe(`${size} · Medium`);
      }
      expect(invitation.native.url).toBe(resource!.url);
      expect(invitation.copyText).toBe(`${invitation.native.text}\n\n${resource!.url}`);
      expect(invitation.copyText).not.toContain("Private progress");
    }
  });

  it("discovers the destination at runtime and keeps the opaque resource path out of the primary preview", () => {
    const identity = identityFor("word-guess");
    const puzzle = generate(identity);
    const generationId = encodeGenerationId(identity);
    const route = { kind: "resource" as const, puzzleId: "word-guess" as const, generationId };
    for (const runtimeOrigin of ["https://preview.example", "https://puzzles.example.org", "http://localhost:5173"]) {
      const resource = getPuzzleShareResource(route, puzzle, runtimeOrigin)!;
      expect(resource.url).toBe(`${runtimeOrigin}/word-guess/${generationId}`);
      const report = "Solved · 3/6";
      const preview = getPuzzleSharePreview(resource, "puzzle", report);
      expect(preview).toEqual({
        title: resource.title, description: resource.description, report: null,
        destination: new URL(runtimeOrigin).host,
      });
      expect(JSON.stringify(preview)).not.toContain(generationId);
      expect(getPuzzleSharePreview(resource, "progress", report).report).toBe(report);
      expect(makePuzzleSharePayload(resource, "puzzle", report).copyText).toBe(`${resource.title} · Puzzle Forge\n${resource.description}\n\n${resource.url}`);
      expect(makePuzzleSharePayload(resource, "progress", report).native.url).toBe(resource.url);
    }
  });

  it("preserves a dated Daily identity and non-default settings without sharing a Today selector", () => {
    const identity = identityFor("word-guess", {
      height: 8,
      provenance: { source: "daily", dateStamp: "2026-11-23" },
    });
    const puzzle = generate(identity);
    const generationId = encodeGenerationId(identity);
    const resource = getPuzzleShareResource({ kind: "resource", puzzleId: "word-guess", generationId }, puzzle, origin);
    expect(resource?.url).toBe(`${origin}/word-guess/${generationId}`);
    expect(resource?.description).toBe("Daily 2026-11-23\n5 letters · 8 guesses");
    const decoded = decodeGenerationId("word-guess", generationId);
    expect(decoded).toMatchObject({ ok: true, identity: { height: 8, provenance: identity.provenance } });
  });

  it("uses existing image artwork for the preview without altering the link or share payload", () => {
    const identity = identityFor("jigsaw");
    const puzzle = generate(identity);
    if (puzzle.kind !== "tiles") throw new Error("Expected image puzzle");
    const resource = getPuzzleShareResource({ kind: "resource", puzzleId: "jigsaw", generationId: encodeGenerationId(identity) }, puzzle, origin)!;
    expect(getPuzzleSharePreview(resource, "puzzle", null).artwork).toEqual({
      src: puzzle.asset.files.thumbnail, alt: puzzle.asset.alt,
    });
    expect(makePuzzleSharePayload(resource, "puzzle", null).copyText).toBe(`${resource.title} · Puzzle Forge\n${resource.description}\n\n${resource.url}`);
  });

  it("uses committed non-default settings in the production composition", () => {
    const resourceFor = (identity: GenerationIdentity) => getPuzzleShareResource(
      { kind: "resource", puzzleId: identity.puzzleId, generationId: encodeGenerationId(identity) },
      generate(identity), origin,
    )!;
    const jigsaw = resourceFor(identityFor("jigsaw", {
      jigsawCutStyle: "flowing", jigsawBoundaryMode: "contoured", jigsawSpecialPiecesMode: "rare",
    }));
    expect(jigsaw.description).toContain("Flowing cut · Contoured edges · Special pieces: Rare");
    const solitaire = resourceFor(identityFor("klondike-solitaire", {
      solitaireVariation: { drawMode: "draw-3", redeals: 1, wasteMode: "relaxed", knownSolvable: true },
    }));
    expect(solitaire.description).toBe("Klondike · Draw 3\n1 redeal · Any visible card");
    const sudoku = resourceFor(identityFor("sudoku", { sudokuVariation: "diagonal", difficulty: "Hard" }));
    expect(sudoku.description).toBe("9 × 9 · Diagonal · Hard");
    const wordSearch = resourceFor(identityFor("word-search", { wordSearchTheme: "ocean" }));
    expect(wordSearch.description).toBe("Ocean · Medium\n10 × 10 · 9 words");
  });

  it("does not share an uncommitted or mismatched resource", () => {
    const identity = identityFor("word-guess");
    const puzzle = generate(identity);
    expect(getPuzzleShareResource({ kind: "puzzle", puzzleId: "word-guess" }, puzzle, origin)).toBeNull();
    expect(getPuzzleShareResource({ kind: "resource", puzzleId: "word-guess", generationId: "invalid" }, puzzle, origin)).toBeNull();
    expect(getPuzzleShareResource({
      kind: "resource", puzzleId: "word-guess",
      generationId: encodeGenerationId({ ...identity, seed: "different" }),
    }, puzzle, origin)).toBeNull();
  });

  it("composes invitations and optional reports with the same canonical URL", () => {
    const resource = { puzzleInstanceId: "local", title: "Word Guess", description: "5 letters · 6 guesses · Daily 2026-11-23", url: `${origin}/word-guess/example` };
    const report = formatWordGuessShareText({ answer: "CRANE",
      guesses: ["SLATE"], maxGuesses: 6, status: "playing" });
    const invitation = makePuzzleSharePayload(resource, "puzzle", report);
    const identity = `Word Guess · Puzzle Forge\n${resource.description}`;
    expect(invitation.copyText).toBe(`${identity}\n\n${resource.url}`);
    expect(invitation.native).toEqual({ title: "Word Guess · Puzzle Forge", text: identity, url: resource.url });
    expect(invitation.copyText).not.toContain(report);
    const progress = makePuzzleSharePayload(resource, "progress", report);
    expect(progress.native.url).toBe(resource.url);
    expect(progress.copyText).toBe(`${identity}\n\n${report}\n\n${resource.url}`);
    expect(progress.native.text).toBe(`${identity}\n\n${report}`);
    expect(progress.copyText).toContain(resource.description);
    expect(progress.native.text).toContain(resource.description);
    expect(progress.copyText).toContain("🟩");
    expect(progress.copyText).not.toMatch(/CRANE|SLATE|local/);
    expect(makePuzzleSharePayload(resource, "progress", null)).toEqual(invitation);
  });
});

describe("spoiler-safe progress reports", () => {
  it("counts only entered editable cells without revealing their values", () => {
    const puzzle = generate(identityFor("sudoku"));
    if (puzzle.kind !== "grid") throw new Error("Expected a grid");
    const cells = prepareGridCells(puzzle);
    expect(formatPuzzleShareProgress(puzzle, { ...emptyProgress(), gridCells: cells })).toBeNull();
    const index = puzzle.cells.findIndex((cell) => !cell.locked);
    cells[index] = { ...cells[index]!, value: "PRIVATE" };
    expect(formatPuzzleShareProgress(puzzle, { ...emptyProgress(), gridCells: cells }))
      .toBe("In progress · 1 cell entered");
  });

  it("counts Nonogram marks, not purported correct cells", () => {
    const puzzle = generate(identityFor("nonogram"));
    if (puzzle.kind !== "grid") throw new Error("Expected a grid");
    const cells = prepareGridCells(puzzle);
    cells[0] = { ...cells[0]!, value: "×" };
    expect(formatPuzzleShareProgress(puzzle, { ...emptyProgress(), gridCells: cells }))
      .toContain("1 cell marked");
  });

  it("reports found-word count without revealing words or accepting stale progress", () => {
    const puzzle = generate(identityFor("word-search", { wordSearchTheme: "animals" }));
    if (puzzle.kind !== "word-search") throw new Error("Expected Word Search");
    const found = [puzzle.targets[0]!.word];
    const progress = { ...emptyProgress(), wordSearchProgress: { baselineChecksum: puzzle.checksum, found } };
    expect(formatPuzzleShareProgress(puzzle, progress)).toBe(`In progress · 1/${puzzle.targets.length} words found`);
    expect(formatPuzzleShareProgress(puzzle, { ...progress, wordSearchProgress: { baselineChecksum: "wrong", found } })).toBeNull();
    expect(formatPuzzleShareProgress(puzzle, { ...progress, wordSearchProgress: { baselineChecksum: puzzle.checksum, found: [...found, ...found] } })).toBeNull();
    expect(formatPuzzleShareProgress(puzzle, { ...progress, wordSearchProgress: { baselineChecksum: puzzle.checksum, found: ["INVALID TARGET"] } })).toBeNull();
    expect(formatPuzzleShareProgress(puzzle, { ...progress, wordSearchProgress: { baselineChecksum: puzzle.checksum, found: puzzle.targets.map(target => target.word) } })).toBe(`Solved · ${puzzle.targets.length}/${puzzle.targets.length} words found`);
  });

  it("keeps Word Guess's live report separate from generic grid entries", () => {
    const puzzle = generate(identityFor("word-guess"));
    if (puzzle.kind !== "grid") throw new Error("Expected a grid");
    expect(formatPuzzleShareProgress(puzzle, { ...emptyProgress(), gridCells: prepareGridCells(puzzle) })).toBeNull();
  });

  it("reports card moves and foundation count, never the deal", () => {
    const puzzle = generate(identityFor("klondike-solitaire"));
    if (puzzle.kind !== "cards") throw new Error("Expected cards");
    const progress = { ...emptyProgress(), cardStacks: puzzle.stacks };
    expect(formatPuzzleShareProgress(puzzle, progress)).toBeNull();
    expect(formatPuzzleShareProgress(puzzle, { ...progress, solitaireStats: {
      ...initialSolitaireStats, moveCount: 3,
    } })).toBe("In progress · 0/52 cards in foundations · 3 moves");
    const cards = puzzle.stacks.flatMap(stack => stack.cards);
    const cardStacks = puzzle.stacks.map(stack => ({ ...stack, cards: stack.role === "foundation" ? cards.filter(card => stack.id === `foundation-${card.suit}`) : [] }));
    expect(formatPuzzleShareProgress(puzzle, { ...progress, cardStacks, solitaireStats: {
      ...initialSolitaireStats, moveCount: 104,
    } })).toBe("Won · 104 moves");
  });

  it("reports Jigsaw assembly membership without revealing positions", () => {
    const puzzle = generate(identityFor("jigsaw"));
    if (puzzle.kind !== "tiles" || puzzle.puzzleId !== "jigsaw") throw new Error("Expected Jigsaw");
    const first = puzzle.tiles[0]!.id;
    const second = puzzle.tiles[1]!.id;
    const report = formatPuzzleShareProgress(puzzle, {
      ...emptyProgress(),
      jigsawRuntime: {
        snapshot: { placements: [], assembly: { joinedComponents: [[first, second]], anchoredPieceIds: [first] } },
        history: { undoStack: [], redoStack: [] },
      },
    });
    expect(report).toContain("Largest group: 2 pieces");
    expect(report).not.toContain("Solved");
    const ids = puzzle.tiles.map(tile => tile.id);
    const groups = [ids.slice(0, 8), ids.slice(8)];
    const assemblyReport = (joinedComponents: string[][]) => formatPuzzleShareProgress(puzzle, {
      ...emptyProgress(),
      jigsawRuntime: {
        snapshot: { placements: [], assembly: { joinedComponents, anchoredPieceIds: [] } },
        history: { undoStack: [], redoStack: [] },
      },
    });
    expect(assemblyReport(groups)).toBe("In progress · Largest group: 8 pieces");
    expect(assemblyReport([ids])).toBe("Completed");
  });

  it.each(["tile-swap", "sliding-puzzle"] as const)("reports %s move count without tile order", (puzzleId) => {
    const puzzle = generate(identityFor(puzzleId));
    if (puzzle.kind !== "tiles" || puzzle.puzzleId === "jigsaw") throw new Error("Expected image tiles");
    const report = formatPuzzleShareProgress(puzzle, {
      ...emptyProgress(),
      imageTileRuntime: {
        state: { tiles: puzzle.tiles, emptyIndex: puzzle.puzzleId === "sliding-puzzle" ? puzzle.emptyIndex : undefined, moveCount: 7 },
        history: { undoStack: [], redoStack: [] },
      },
    });
    expect(report).toContain("7 moves");
  });
});

describe("platform share transport", () => {
  const data = { title: "Puzzle", url: `${origin}/sudoku/resource` };
  it("hands off a link and optional text through the native API", async () => {
    const share = vi.fn(async () => undefined);
    const transport = { share, canShare: vi.fn(() => true) };
    expect(await sharePuzzleNatively(transport, data)).toBe("handed-off");
    expect(share).toHaveBeenCalledWith(data);
  });

  it("treats cancellation separately and never silently copies", async () => {
    const writeText = vi.fn(async () => undefined);
    const share = vi.fn(async () => { throw { name: "AbortError" }; });
    const transport = { share, clipboard: { writeText } };
    expect(await sharePuzzleNatively(transport, data)).toBe("cancelled");
    expect(writeText).not.toHaveBeenCalled();
  });

  it("handles missing, blocked and rejected native transports", async () => {
    expect(canUseNativePuzzleShare({}, data)).toBe(false);
    expect(await sharePuzzleNatively({}, data)).toBe("unavailable");
    expect(canUseNativePuzzleShare({ share: async () => undefined, canShare: () => false }, data)).toBe(false);
    expect(await sharePuzzleNatively({ share: async () => { throw new Error("denied"); } }, data)).toBe("unavailable");
  });

  it("only acknowledges a successful explicit clipboard write", async () => {
    const writeText = vi.fn(async () => undefined);
    expect(await copyPuzzleShare({ clipboard: { writeText } }, data.url)).toBe(true);
    expect(writeText).toHaveBeenCalledWith(data.url);
    expect(await copyPuzzleShare({}, data.url)).toBe(false);
    expect(await copyPuzzleShare({ clipboard: { writeText: async () => { throw new Error("denied"); } } }, data.url)).toBe(false);
  });
});

describe("Peg Solitaire sharing", () => {
  it("reports peg count after a jump, not empty-hole entries or starting progress", () => {
    const puzzle = generate(identityFor("peg-solitaire", { seed: "classic" }));
    if (puzzle.kind !== "grid") throw new Error("Expected grid");
    expect(formatPuzzleShareProgress(puzzle, { ...emptyProgress(), gridCells: puzzle.cells })).toBeNull();
    const jump = legalPegJumps(pegPosition(puzzle.cells))[0];
    const cells = applyPegJump(puzzle.cells, jump.from, jump.to)!;
    expect(formatPuzzleShareProgress(puzzle, { ...emptyProgress(), gridCells: cells })).toBe("In progress · 31 pegs left");
  });
});
