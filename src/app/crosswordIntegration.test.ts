import { readCrosswordTestBank } from "../games/crossword/testBank";
import { describe, expect, it } from "vitest";
import { getPuzzleDefinition, isGeneratable } from "../catalog/puzzleCatalog";
import { generatePuzzle } from "../games/registry";
import { parseCrosswordClueBank } from "../games/crossword/clues";
import { defaultSolitaireVariation } from "../games/solitaire/variation";
import { defaultSudokuVariation } from "../games/sudoku/variation";
import { canMoveCrosswordHistory, crosswordHistoryLimit, isCrosswordComplete, moveCrosswordHistory, recordCrosswordEdit, restoreCrosswordProgress, writeCrosswordLetter } from "../games/crossword/progress";
import { resolveGenerationIdentity } from "./generationSettings";
import { generatedPuzzleMatchesIdentity } from "./generationIdentity";
import { decodeGenerationId, encodeGenerationId } from "./puzzleResourceIdentity";
import { parseAppRoute } from "./routes";
import { makeDailyResourceLocatorPath, resolveDailyResource } from "./dailyResource";
import { buildFreshSessionForGeneratedPuzzle, clonePuzzleSession } from "./usePuzzleSessions";
import { buildPersistedPuzzleSession, restorePuzzleSessionFromPersisted } from "./session";
import { formatPuzzleShareProgress, getPuzzleShareResource } from "./puzzleShare";
import { initialSolitaireStats } from "./session";

const bank: unknown = readCrosswordTestBank();
const identity = resolveGenerationIdentity({
  puzzleId: "crossword", currentPuzzle: null,
  runtimeSettings: { seed: "crossword-integration", width: 5, height: 5, difficulty: "Hard",
    requireUniqueSolution: true, sudokuVariation: defaultSudokuVariation, solitaireVariation: defaultSolitaireVariation },
  makeSeed: () => "unused",
});
const generate = () => generatePuzzle(identity, undefined, undefined, bank);
const generateWithRevisedClues = () => generatePuzzle(identity, undefined, undefined, parseCrosswordClueBank(bank).map(record => ({
  ...record, senses: record.senses.map(sense => ({ ...sense, clues: sense.clues.map(clue => clue + " (revised)") })),
})));

describe("Crossword platform integration", () => {
  it("round-trips independent dimensions and dimension-specific daily tracks", () => {
    expect(isGeneratable(getPuzzleDefinition("crossword"))).toBe(true);
    expect(parseAppRoute("/crossword", "")).toEqual({ kind: "puzzle", puzzleId: "crossword" });
    expect(identity.width).toBe(5);
    expect(identity.height).toBe(5);
    const generationId = encodeGenerationId(identity);
    expect(encodeGenerationId({ ...identity, difficulty: "Easy" })).toBe(generationId);
    const rectangular = { ...identity, width: 6, height: 7 };
    const rectangularId = encodeGenerationId(rectangular);
    expect(rectangularId).not.toBe(generationId);
    expect(rectangularId).not.toBe(encodeGenerationId({ ...rectangular, width: 7, height: 6 }));
    expect(decodeGenerationId("crossword", rectangularId)).toMatchObject({ ok: true, identity: { width: 6, height: 7 } });
    const fullSizeId = encodeGenerationId({ ...identity, width: 15, height: 15 });
    expect(decodeGenerationId("crossword", fullSizeId)).toMatchObject({ ok: true, identity: { width: 15, height: 15 } });
    expect(() => encodeGenerationId({ ...identity, width: 16 })).toThrow();
    const decoded = decodeGenerationId("crossword", generationId);
    expect(decoded.ok && generatedPuzzleMatchesIdentity(generate(), decoded.identity)).toBe(true);
    const compactDaily = resolveDailyResource("crossword", "2026-11-25", "");
    const rectangleDaily = resolveDailyResource("crossword", "2026-11-25", "?size=6x7");
    expect(compactDaily.ok).toBe(true);
    expect(rectangleDaily.ok).toBe(true);
    if (!compactDaily.ok || !rectangleDaily.ok) throw new Error("Daily resolution failed");
    expect(rectangleDaily.identity.seed).not.toBe(compactDaily.identity.seed);
    expect(makeDailyResourceLocatorPath(rectangleDaily.identity)).toBe("/crossword/daily/2026-11-25?size=6x7");
    expect(resolveDailyResource("crossword", "2026-11-25", "?size=5x5")).toMatchObject({ ok: true, query: "" });
    expect(resolveDailyResource("crossword", "2026-11-25", "?size=15x15")).toMatchObject({ ok: true, identity: { width: 15, height: 15 } });
    expect(resolveDailyResource("crossword", "2026-11-25", "?size=16x5").ok).toBe(false);
    expect(resolveDailyResource("crossword", "2026-11-25", "?difficulty=hard").ok).toBe(false);
    expect(() => generatePuzzle(identity)).toThrow();
  });

  it("generates a rectangular board through the same registry without substituting dimensions", () => {
    const words = ["ABCDE", "FGHIJ", "KLMNO", "PQRST", "UVWXY", "ZABCD",
      "AFKPUZ", "BGLQVA", "CHMRWB", "DINSXC", "EJOTYD"];
    const inventory = words.map(answer => ({ answer, senses: [{ clues: [answer + " clue"] }] }));
    for (const [width, height] of [[5, 6], [6, 5]]) {
      const request = { ...identity, width, height };
      const puzzle = generatePuzzle(request, undefined, undefined, inventory);
      if (puzzle.kind !== "crossword") throw new Error("Unexpected puzzle kind");
      expect([puzzle.width, puzzle.height]).toEqual([width, height]);
      expect(puzzle.id).toBe(`crossword:${width}x${height}:${request.seed}`);
      expect(generatedPuzzleMatchesIdentity(puzzle, request)).toBe(true);
      expect(generatedPuzzleMatchesIdentity(puzzle, { ...request, width: height, height: width })).toBe(false);
      expect(puzzle.solution).toHaveLength(width * height);
      expect(new Set(puzzle.entries.map(entry => entry.cells.map(cell => puzzle.solution[cell]).join("")))).toEqual(new Set(words));
      expect(puzzle.checksum).toBe(JSON.stringify(["crossword", width, height, puzzle.solution]));
      const resource = { puzzleId: "crossword" as const, generationId: encodeGenerationId(request) };
      const shared = getPuzzleShareResource({ kind: "resource", ...resource }, puzzle, "https://example.test");
      expect(shared?.url).toBe("https://example.test/crossword/" + resource.generationId);
      expect(shared?.description).toBe(`${width} × ${height} · ${puzzle.entries.length} clues`);
      const session = buildFreshSessionForGeneratedPuzzle(puzzle);
      if (session.kind !== "crossword") throw new Error("Unexpected session");
      const persisted = buildPersistedPuzzleSession(resource, session)!;
      expect(restorePuzzleSessionFromPersisted(persisted, puzzle)?.progress).toEqual(session.progress);
      const regenerated = generatePuzzle(request, undefined, undefined, [...inventory].reverse());
      expect(regenerated.kind === "crossword" && regenerated.solution).toBe(puzzle.solution);
    }
    expect(() => generatePuzzle({ ...identity, width: 5, height: 16 }, undefined, undefined, inventory)).toThrow("Invalid Crossword dimensions");
  });

  it("round-trips a full-size generated puzzle, editing history and Share", () => {
    // Fully open synthetic fixture with distinct rows and columns. No
    // dependence on editorial inventory changes or measured search speed.
    const rows = Array.from({ length: 15 }, (_, row) => Array.from({ length: 15 }, (_, column) =>
      String.fromCharCode(65 + (row * 17 + column * 7 + row * column * 3) % 26)).join(""));
    const columns = Array.from({ length: 15 }, (_, column) => rows.map(row => row[column]).join(""));
    const words = [...rows, ...columns];
    const inventory = words.map(answer => ({ answer, senses: [{ clues: [answer + " clue"] }] }));
    const request = { ...identity, width: 15, height: 15 };
    const puzzle = generatePuzzle(request, undefined, undefined, inventory);
    if (puzzle.kind !== "crossword") throw new Error("Unexpected puzzle kind");
    expect([puzzle.width, puzzle.height]).toEqual([15, 15]);
    expect(puzzle.solution).toHaveLength(225);
    expect(new Set(puzzle.entries.map(entry => entry.cells.map(cell => puzzle.solution[cell]).join("")))).toEqual(new Set(words));
    const generationId = encodeGenerationId(request);
    const decoded = decodeGenerationId("crossword", generationId);
    if (!decoded.ok) throw new Error("Full-size resource did not decode");
    expect(generatedPuzzleMatchesIdentity(puzzle, decoded.identity)).toBe(true);
    const session = buildFreshSessionForGeneratedPuzzle(puzzle);
    if (session.kind !== "crossword") throw new Error("Unexpected session");
    const edit = recordCrosswordEdit(puzzle, session.progress, writeCrosswordLetter(puzzle, session.progress, 224, "A"))!;
    const undone = moveCrosswordHistory(puzzle, edit, "undo")!;
    expect(undone.letters).toHaveLength(225);
    const resource = { puzzleId: "crossword" as const, generationId };
    const persisted = buildPersistedPuzzleSession(resource, { ...session, progress: { kind: "crossword", ...undone } })!;
    const regenerated = generatePuzzle(decoded.identity, undefined, undefined, [...inventory].reverse());
    if (regenerated.kind !== "crossword") throw new Error("Unexpected regenerated puzzle");
    expect(regenerated.solution).toBe(puzzle.solution);
    const restored = restorePuzzleSessionFromPersisted(persisted, regenerated);
    expect(restored?.progress).toEqual({ kind: "crossword", ...undone });
    if (restored?.kind !== "crossword") throw new Error("Full-size session did not restore");
    expect(moveCrosswordHistory(regenerated, restored.progress, "redo")?.letters).toBe(edit.letters);
    expect(getPuzzleShareResource({ kind: "resource", ...resource }, regenerated, "https://example.test")).toMatchObject({
      url: "https://example.test/crossword/" + generationId, description: "15 × 15 · 30 clues",
    });
  });

  it("persists bounded edit history at the actual undo position, including redo", () => {
    const session = buildFreshSessionForGeneratedPuzzle(generate());
    if (session.kind !== "crossword") throw new Error("Unexpected puzzle kind");
    const board = session.puzzle;
    const cell = board.blocks.findIndex(block => !block);
    const fresh = session.progress;
    const edit = (current: typeof fresh, letter: string) =>
      recordCrosswordEdit(board, current, writeCrosswordLetter(board, current, cell, letter))!;
    const a = edit(fresh, "A");
    const z = recordCrosswordEdit(board, a, writeCrosswordLetter(board, a, cell, "Z"))!;
    expect(recordCrosswordEdit(board, z, z)).toBeNull();
    const undone = moveCrosswordHistory(board, z, "undo")!;
    expect(undone.letters).toBe(a.letters);
    const resource = { puzzleId: "crossword" as const, generationId: encodeGenerationId(identity) };
    const persisted = buildPersistedPuzzleSession(resource, { ...session, progress: { kind: "crossword", ...undone } })!;
    expect(persisted.progress).toEqual({ kind: "crossword", letters: a.letters,
      history: { undo: [fresh.letters], redo: [z.letters] } });
    const revised = generateWithRevisedClues();
    if (revised.kind !== "crossword") throw new Error("Unexpected puzzle kind");
    expect(revised.solution).toBe(board.solution);
    expect(revised.entries[0].clue).not.toBe(board.entries[0].clue);
    expect(revised.checksum).toBe(board.checksum);
    const restored = restorePuzzleSessionFromPersisted(persisted, revised);
    if (restored?.kind !== "crossword") throw new Error("History did not restore");
    expect(restored.progress.letters).toBe(undone.letters);
    expect(restored.progress.history).toEqual(undone.history);
    expect(moveCrosswordHistory(board, restored.progress, "redo")?.letters).toBe(z.letters);
    const branched = recordCrosswordEdit(board, restored.progress, writeCrosswordLetter(board, restored.progress, cell, "B"))!;
    expect(canMoveCrosswordHistory(board, branched, "redo")).toBe(false);
    expect(moveCrosswordHistory(board, branched, "undo")?.letters).toBe(a.letters);
    const reset = buildFreshSessionForGeneratedPuzzle(board);
    expect(reset.progress).toEqual(fresh);
    expect(moveCrosswordHistory(board, fresh, "undo")).toBeNull();
    expect(restoreCrosswordProgress(board, { ...undone, history: { undo: ["A".repeat(25)], redo: [] } })).toBeNull();
    expect(restoreCrosswordProgress(board, { ...undone, history: { undo: Array(crosswordHistoryLimit + 1).fill(fresh.letters), redo: [] } })).toBeNull();
    expect(moveCrosswordHistory(board, { ...undone, letters: board.solution }, "undo")).toBeNull();
    let repeated = a;
    for (let i = 0; i < crosswordHistoryLimit + 10; i++) {
      repeated = recordCrosswordEdit(board, repeated, writeCrosswordLetter(board, repeated, cell, i % 2 ? "A" : "Z"))!;
    }
    expect(repeated.history?.undo.length).toBe(crosswordHistoryLimit);
    const cloned = clonePuzzleSession({ ...session, progress: { kind: "crossword", ...undone } });
    if (cloned.kind !== "crossword") throw new Error("Unexpected clone");
    expect(cloned.progress.history).toEqual(undone.history);
    expect(cloned.progress.history?.undo).not.toBe(undone.history?.undo);
  });

  it("persists only player letters, validates regenerated geometry and baseline, and shares no answers", () => {
    const session = buildFreshSessionForGeneratedPuzzle(generate());
    if (session.kind !== "crossword") throw new Error("Unexpected puzzle kind");
    const cell = session.puzzle.blocks.findIndex(block => !block);
    const progress = writeCrosswordLetter(session.puzzle, session.progress, cell, "A");
    const current = { ...session, progress: { kind: "crossword" as const, ...progress } };
    const resource = { puzzleId: "crossword" as const, generationId: encodeGenerationId(identity) };
    const persisted = buildPersistedPuzzleSession(resource, current)!;
    expect(persisted.progress).toEqual({ kind: "crossword", letters: progress.letters });
    expect(clonePuzzleSession(current)).toEqual(current);
    expect(restorePuzzleSessionFromPersisted(persisted, generate())?.progress).toEqual(current.progress);
    expect(restorePuzzleSessionFromPersisted({ ...persisted, baselineChecksum: "wrong" }, generate())).toBeNull();
    expect(restorePuzzleSessionFromPersisted({ ...persisted, progress: { kind: "crossword", letters: "A".repeat(25) } }, generate())).toBeNull();
    const solved = { ...progress, letters: session.puzzle.solution };
    expect(isCrosswordComplete(session.puzzle, solved)).toBe(true);
    const completed = buildPersistedPuzzleSession(resource, { ...current, progress: { kind: "crossword", ...solved } })!;
    const revised = generateWithRevisedClues();
    expect(restorePuzzleSessionFromPersisted(persisted, revised)?.progress).toEqual(current.progress);
    const restored = restorePuzzleSessionFromPersisted(completed, revised);
    expect(restored?.kind === "crossword" && isCrosswordComplete(restored.puzzle, restored.progress)).toBe(true);
    // Removing a used answer forces a different fill for the same resource.
    const answer = session.puzzle.entries[0].cells.map(index => session.puzzle.solution[index]).join("");
    const changed = generatePuzzle(identity, undefined, undefined, parseCrosswordClueBank(bank).filter(record => record.answer !== answer));
    if (changed.kind !== "crossword") throw new Error("Unexpected puzzle kind");
    expect(changed.solution).not.toBe(session.puzzle.solution);
    expect(changed.checksum).not.toBe(session.puzzle.checksum);
    expect(restorePuzzleSessionFromPersisted(persisted, changed)).toBeNull();
    expect(restorePuzzleSessionFromPersisted(completed, changed)).toBeNull();
    const share = getPuzzleShareResource({ kind: "resource", ...resource }, session.puzzle, "https://example.test");
    expect(share?.url).toBe("https://example.test/crossword/" + resource.generationId);
    const report = { gridCells: null, cardStacks: null, solitaireStats: initialSolitaireStats,
      imageTileRuntime: null, jigsawRuntime: null, wordSearchProgress: null, crosswordProgress: progress };
    expect(formatPuzzleShareProgress(session.puzzle, report)).toBe("In progress · 1 letter entered");
    expect(formatPuzzleShareProgress(session.puzzle, { ...report, crosswordProgress: solved })).toBe("Solved");
  });
});
