import { describe, expect, it } from "vitest";
import { generateMinesweeper } from "../games/minesweeper/generate";
import { getMinefield, playMineAction } from "../games/minesweeper/rules";
import { needsAbandonmentConfirmation } from "./abandonmentPolicy";
import { resolveDailyResource } from "./dailyResource";
import { generatedPuzzleMatchesIdentity } from "./generationIdentity";
import { decodeGenerationId, encodeGenerationId } from "./puzzleResourceIdentity";
import { buildPersistedPuzzleSession, restorePuzzleSessionFromPersisted, type PuzzleSession } from "./session";

describe("Minesweeper platform integration", () => {
  const puzzle = generateMinesweeper({ puzzleId: "minesweeper", seed: "restore", difficulty: "Hard", width: 12, height: 12 });
  const runtime = (gridCells: typeof puzzle.cells) => ({ gridCells, cardStacks: null, solitaireStats: null, jigsawAssembly: null, workspaceProgress: null });

  it("round-trips the opening anchor and flags, and restores defeat", () => {
    const flag = playMineAction(puzzle, puzzle.cells, 2, "flag")!;
    const first = playMineAction(puzzle, flag, 0, "reveal")!;
    const field = getMinefield(puzzle, first)!;
    const failed = playMineAction(puzzle, first, field.indexOf(-1), "reveal")!;
    for (const cells of [flag, first, failed]) {
      const session: PuzzleSession = { kind: "grid", puzzle, progress: { kind: "grid", cells, selectedCell: null } };
      const persisted = buildPersistedPuzzleSession({ puzzleId: "minesweeper", generationId: "test" }, session)!;
      const restored = restorePuzzleSessionFromPersisted(persisted, puzzle);
      expect(restored?.kind).toBe("grid");
      if (restored?.kind !== "grid") throw new Error("Expected grid");
      expect(restored.progress.cells).toEqual(cells);
      expect(getMinefield(puzzle, restored.progress.cells)).toEqual(getMinefield(puzzle, cells));
      if (persisted.progress.kind !== "grid") throw new Error("Expected grid");
      persisted.progress.cells[0].value = "invalid";
      expect(restorePuzzleSessionFromPersisted(persisted, puzzle)).toBeNull();
    }
    expect(needsAbandonmentConfirmation(puzzle, runtime(puzzle.cells))).toBe(false);
    expect(needsAbandonmentConfirmation(puzzle, runtime(flag))).toBe(true);
    expect(needsAbandonmentConfirmation(puzzle, runtime(first))).toBe(true);
    expect(needsAbandonmentConfirmation(puzzle, runtime(failed))).toBe(false);
  });

  it("resolves difficulty-relative Daily locators with canonical board dimensions", () => {
    const daily = resolveDailyResource("minesweeper", "2026-12-17", "?difficulty=expert");
    expect(daily.ok).toBe(true);
    if (!daily.ok) throw new Error("Daily should resolve");
    const identity = daily.identity;
    expect(identity).toMatchObject({ width: 12, height: 16, difficulty: "Expert" });
    expect(decodeGenerationId("minesweeper", encodeGenerationId(identity))).toMatchObject({ ok: true, identity: { width: 12, height: 16, difficulty: "Expert" } });
    expect(generatedPuzzleMatchesIdentity(puzzle, { ...identity, seed: puzzle.seed })).toBe(false);
    expect(resolveDailyResource("minesweeper", "2026-12-17", "?unique=true").ok).toBe(false);
  });
});
