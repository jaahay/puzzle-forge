import { describe, expect, it } from "vitest";
import { generateSlitherlink } from "../games/slitherlink/generate";
import { isGridPuzzleSolved } from "../interactions/gridChecking";
import { needsAbandonmentConfirmation } from "./abandonmentPolicy";
import { resolveDailyResource } from "./dailyResource";
import { generatedPuzzleMatchesIdentity } from "./generationIdentity";
import { decodeGenerationId, encodeGenerationId } from "./puzzleResourceIdentity";
import { buildPersistedPuzzleSession, restorePuzzleSessionFromPersisted, type PuzzleSession } from "./session";

describe("Slitherlink platform integration", () => {
  it("round trips rectangular Daily resources and requires uniqueness", () => {
    const daily = resolveDailyResource("slitherlink", "2026-12-17", "?size=5x8&difficulty=hard");
    expect(daily.ok).toBe(true);
    if (!daily.ok) throw new Error("Daily should resolve");
    expect(daily.identity).toMatchObject({ width: 5, height: 8, difficulty: "Hard", requireUniqueSolution: true });
    const encoded = encodeGenerationId(daily.identity);
    const decoded = decodeGenerationId("slitherlink", encoded);
    expect(decoded).toMatchObject({ ok: true, identity: { width: 5, height: 8, difficulty: "Hard", requireUniqueSolution: true, seed: daily.identity.seed, provenance: daily.identity.provenance } });
    if (decoded.ok) expect(encodeGenerationId(decoded.identity)).toBe(encoded);
    expect(resolveDailyResource("slitherlink", "2026-12-17", "?unique=false").ok).toBe(false);
    const puzzle = generateSlitherlink(daily.identity);
    expect(generatedPuzzleMatchesIdentity(puzzle, { ...daily.identity, provenance: undefined })).toBe(true);
    expect(generatedPuzzleMatchesIdentity(puzzle, { ...daily.identity, provenance: undefined, difficulty: "Easy" })).toBe(false);
  });

  it("rejects progress against a changed baseline even when dimensions and loop lengths agree", () => {
    const params = { puzzleId: "slitherlink" as const, width: 5, height: 5, difficulty: "Easy" as const };
    // These seeds collided when the checksum summed characters instead of preserving order.
    const puzzle = generateSlitherlink({ ...params, seed: "fingerprint0" });
    const replacement = generateSlitherlink({ ...params, seed: "fingerprint12" });
    expect(puzzle.answerKey!.filter(Boolean).length).toBe(replacement.answerKey!.filter(Boolean).length);
    expect(puzzle.slitherlinkClues).not.toEqual(replacement.slitherlinkClues);
    expect(puzzle.answerKey).not.toEqual(replacement.answerKey);
    expect(puzzle.checksum).not.toBe(replacement.checksum);
    const cells = puzzle.cells.map((cell, i) => ({ ...cell, value: i === 0 ? "line" : "" }));
    const session: PuzzleSession = { kind: "grid", puzzle, progress: { kind: "grid", cells, selectedCell: null } };
    const persisted = buildPersistedPuzzleSession({ puzzleId: "slitherlink", generationId: "test" }, session)!;
    expect(restorePuzzleSessionFromPersisted(persisted, { ...replacement, seed: puzzle.seed, id: puzzle.id })).toBeNull();
  });

  it("restores explicit edge marks, rejects invalid marks and recognizes completion", () => {
    const puzzle = generateSlitherlink({ puzzleId: "slitherlink", seed: "restore", width: 5, height: 6 });
    const cells = puzzle.cells.map((cell, i) => ({ ...cell, value: i === 0 ? "line" : i === 1 ? "cross" : "" }));
    const session: PuzzleSession = { kind: "grid", puzzle, progress: { kind: "grid", cells, selectedCell: null } };
    const persisted = buildPersistedPuzzleSession({ puzzleId: "slitherlink", generationId: "test" }, session)!;
    const restored = restorePuzzleSessionFromPersisted(persisted, puzzle);
    expect(restored?.kind).toBe("grid");
    if (restored?.kind !== "grid" || persisted.progress.kind !== "grid") throw new Error("Expected grid");
    expect(restored.progress.cells).toEqual(cells);
    persisted.progress.cells[0].value = "invalid";
    expect(restorePuzzleSessionFromPersisted(persisted, puzzle)).toBeNull();
    const runtime = (gridCells: typeof cells) => ({ gridCells, cardStacks: null, solitaireStats: null, jigsawAssembly: null, workspaceProgress: null });
    expect(needsAbandonmentConfirmation(puzzle, runtime(cells))).toBe(true);
    const solved = puzzle.cells.map((c,i) => ({ ...c, value: puzzle.answerKey![i] || "cross" }));
    expect(isGridPuzzleSolved(puzzle, solved)).toBe(true);
    expect(needsAbandonmentConfirmation(puzzle, runtime(solved))).toBe(false);
  });
});
