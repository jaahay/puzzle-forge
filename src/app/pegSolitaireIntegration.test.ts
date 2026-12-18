import { describe, expect, it } from "vitest";
import { generatePegSolitaire } from "../games/pegSolitaire/generate";
import { applyPegJump, pegCells, pegPosition } from "../games/pegSolitaire/rules";
import { isGridPuzzleSolved } from "../interactions/gridChecking";
import { needsAbandonmentConfirmation } from "./abandonmentPolicy";
import { makeEmptyGridHistoryState, makeGridHistoryEntry, pushGridHistoryEntry, redoGridHistory, undoGridHistory } from "./gridHistory";
import { buildPersistedPuzzleSession, restorePuzzleSessionFromPersisted, type PuzzleSession } from "./session";
import { supportsGridActionHistory } from "./useGridController";

describe("Peg Solitaire platform integration", () => {
  const puzzle = generatePegSolitaire({ seed: "classic" });
  const initial = puzzle.cells;
  const after = applyPegJump(initial, 10, 24)!;
  const entry = (cells: typeof initial) => makeGridHistoryEntry(cells, null);
  const runtime = (gridCells: typeof initial) => ({
    gridCells, cardStacks: null, solitaireStats: null, jigsawAssembly: null, workspaceProgress: null,
  });

  it("shares history and tracks progress without treating the opening as edited", () => {
    expect(supportsGridActionHistory("peg-solitaire")).toBe(true);
    expect(needsAbandonmentConfirmation(puzzle, runtime(initial))).toBe(false);
    expect(needsAbandonmentConfirmation(puzzle, runtime(after))).toBe(true);
    const solved = pegCells(1n << 24n);
    expect(isGridPuzzleSolved(puzzle, solved)).toBe(true);
    expect(needsAbandonmentConfirmation(puzzle, runtime(solved))).toBe(false);
    const history = pushGridHistoryEntry(makeEmptyGridHistoryState(), entry(initial));
    const undone = undoGridHistory(history, entry(after))!;
    expect(undone.entry.cells).toEqual(initial);
    expect(redoGridHistory(undone.history, entry(initial))!.entry.cells).toEqual(after);
    expect(pushGridHistoryEntry(undone.history, entry(initial)).redoStack).toEqual([]);
  });

  it("restores moved pegs and compact undo/redo history against the generated cross", () => {
    const end = applyPegJump(after, 15, 17)!;
    const session: PuzzleSession = { kind: "grid", puzzle, progress: {
      kind: "grid", cells: after, selectedCell: null, undoStack: [entry(initial)], redoStack: [entry(end)],
    }};
    const resource = { puzzleId: "peg-solitaire" as const, generationId: "test" };
    const persisted = buildPersistedPuzzleSession(resource, session)!;
    const restored = restorePuzzleSessionFromPersisted(persisted, puzzle);
    expect(restored?.kind).toBe("grid");
    if (restored?.kind !== "grid") throw new Error("Expected grid");
    expect(restored.progress.cells).toEqual(after);
    expect(restored.progress.undoStack).toEqual([entry(initial)]);
    expect(restored.progress.redoStack).toEqual([entry(end)]);
    expect(pegPosition(restored.progress.cells)).toBe(pegPosition(after));
    if (persisted.progress.kind !== "grid") throw new Error("Expected grid");
    persisted.progress.cells[24].value = "X";
    expect(restorePuzzleSessionFromPersisted(persisted, puzzle)).toBeNull();
  });
});
