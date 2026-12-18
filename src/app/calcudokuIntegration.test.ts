import { describe, expect, it } from "vitest";
import { generateCalcudoku } from "../games/calcudoku/generate";
import { prepareGridCells } from "../interactions/gridRules";
import { needsAbandonmentConfirmation } from "./abandonmentPolicy";
import { resolveDailyResource } from "./dailyResource";
import { generatedPuzzleMatchesIdentity } from "./generationIdentity";
import { decodeGenerationId, encodeGenerationId } from "./puzzleResourceIdentity";
import { buildPersistedPuzzleSession, restorePuzzleSessionFromPersisted, type PuzzleSession } from "./session";
import { makeGridHistoryEntry, sameGridPlayerState } from "./gridHistory";

describe("Calcudoku platform integration", () => {
  const puzzle = generateCalcudoku({ puzzleId: "calcudoku", seed: "restore", difficulty: "Hard", width: 6, height: 6 });
  const baseline = prepareGridCells(puzzle);
  const open = baseline.findIndex(cell => !cell.locked);
  const selection = { row: baseline[open].row, column: baseline[open].column };
  const notes = baseline.map((cell, i) => i === open ? { ...cell, candidates: "13" } : cell);
  const digit = baseline.map((cell, i) => i === open ? { ...cell, value: "2" } : cell);
  const runtime = (gridCells: typeof puzzle.cells) => ({ gridCells, cardStacks: null, solitaireStats: null, jigsawAssembly: null, workspaceProgress: null });

  it("preserves candidate notes in current progress and both history directions", () => {
    expect(sameGridPlayerState(baseline, notes)).toBe(false);
    expect(needsAbandonmentConfirmation(puzzle, runtime(baseline))).toBe(false);
    expect(needsAbandonmentConfirmation(puzzle, runtime(notes))).toBe(true);
    const session: PuzzleSession = { kind: "grid", puzzle, progress: {
      kind: "grid", cells: notes, selectedCell: selection,
      undoStack: [makeGridHistoryEntry(baseline, selection), makeGridHistoryEntry(notes, selection)],
      redoStack: [makeGridHistoryEntry(digit, selection), makeGridHistoryEntry(notes, selection)],
    } };
    const persisted = buildPersistedPuzzleSession({ puzzleId: "calcudoku", generationId: "test" }, session)!;
    const restored = restorePuzzleSessionFromPersisted(JSON.parse(JSON.stringify(persisted)), puzzle);
    if (restored?.kind !== "grid") throw new Error("Expected restored grid");
    expect(restored.progress.cells[open]).toMatchObject({ value: "", candidates: "13" });
    expect(restored.progress.undoStack?.[1].cells[open].candidates).toBe("13");
    expect(restored.progress.redoStack?.[0].cells[open].value).toBe("2");
    expect(restored.progress.redoStack?.[1].cells[open].candidates).toBe("13");
    if (persisted.progress.kind !== "grid") throw new Error("Expected persisted grid");
    persisted.progress.cells[open].candidates = "79";
    expect(restorePuzzleSessionFromPersisted(persisted, puzzle)).toBeNull();
  });

  it("resolves difficulty-relative Daily locators and exact canonical dimensions", () => {
    for (const [difficulty, size] of [["easy", 4], ["medium", 5], ["hard", 6], ["expert", 6]] as const) {
      const daily = resolveDailyResource("calcudoku", "2026-12-17", `?difficulty=${difficulty}`);
      if (!daily.ok) throw new Error("Expected a Daily identity");
      expect(daily.identity).toMatchObject({ width: size, height: size, requireUniqueSolution: true });
      const decoded = decodeGenerationId("calcudoku", encodeGenerationId(daily.identity));
      expect(decoded).toMatchObject({ ok: true, identity: { puzzleId: "calcudoku", seed: daily.identity.seed, width: size, height: size, difficulty: daily.identity.difficulty, provenance: daily.identity.provenance, requireUniqueSolution: true } });
    }
    expect(generatedPuzzleMatchesIdentity(puzzle, { puzzleId: "calcudoku", seed: puzzle.seed, difficulty: "Expert", width: 6, height: 6, requireUniqueSolution: true, sudokuVariation: "classic", solitaireVariation: { drawMode: "draw-1", redeals: "unlimited", wasteMode: "standard", knownSolvable: false } })).toBe(false);
    expect(resolveDailyResource("calcudoku", "2026-12-17", "?size=4x4").ok).toBe(false);
  });
});
