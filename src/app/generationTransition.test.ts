import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const app = read("../App.tsx");
const grid = read("../components/GridPuzzleWorkspace.tsx");
const sudoku = read("../components/SudokuWorkspace.tsx");
const solitaire = read("../components/SolitaireWorkspace.tsx");
const jigsaw = read("../components/JigsawWorkspace.tsx");
const imageTiles = read("../components/ImageTilePuzzleWorkspace.tsx");
const jigsawPreview = read("../components/TilePuzzlePreview.tsx");
const imagePreview = read("../components/ImageTilePuzzlePreview.tsx");

describe("generation transition boundaries", () => {
  it("captures the outgoing session before worker dispatch and preserves it for failure recovery", () => {
    const start = app.indexOf("  const beginGeneration = (");
    const end = app.indexOf("  const handleGeneratedPuzzle =", start);
    const transition = app.slice(start, end);
    expect(start).toBeGreaterThan(-1);
    expect(transition.indexOf("sessions.saveSession(")).toBeGreaterThan(-1);
    expect(transition.indexOf("sessions.saveSession(")).toBeLessThan(transition.indexOf("generation.beginGeneration("));
    expect(transition).toContain("fallback,");
    expect(transition).toContain("restoreSession(fallback.session, fallback.route)");
    expect(app).toContain("const generation = usePuzzleGeneration(\n    generated => generatedPuzzleHandlerRef.current(generated),\n    message => generationErrorHandlerRef.current(message),");
    expect(app).toContain("generationErrorHandlerRef.current = recoverGenerationFailure;");
  });

  it("does not save a mounted puzzle under a newly selected resource route", () => {
    expect(app).toContain("const routeMatchesSession = (currentRoute: AppRoute, session: PuzzleSession) => {");
    expect(app).toContain("resolvePuzzleResourceSegment(currentRoute.puzzleId, currentRoute.generationId)");
    expect(app).toContain("generatedPuzzleMatchesIdentity(session.puzzle, resolved.identity)");
    expect(app).toContain("!routeMatchesSession(route, session)");
    expect(app).toContain("routeMatchesSession(route, currentSession)");
  });

  it("announces generation failure without replacing the restored puzzle", () => {
    expect(app).toContain('class="generation-failure-notice" role="alert"');
    expect(app).toContain("setGenerationFailureNotice(null)");
    expect(app).toContain("restoreSession(fallback.session, fallback.route)");
    expect(app).toContain("setGenerationFailureNotice(`Could not create the requested puzzle.");
    expect(app).toContain('type="button" onClick={onDismiss}>Dismiss</button>');
    expect(app).toContain('<GenerationFailureNotice message={generationFailureNotice} onDismiss={() => setGenerationFailureNotice(null)} />');
    const recovery = app.slice(app.indexOf("const recoverGenerationFailure ="), app.indexOf("generationErrorHandlerRef.current = recoverGenerationFailure"));
    expect(recovery).not.toContain("setStatusMessage(`Could not generate");
  });

  it("keeps replacement progress separate from gameplay feedback and initial loading", () => {
    const layout = readFileSync(new URL("../components/PuzzleWorkspaceLayout.tsx", import.meta.url), "utf8");
    expect(layout).toContain('pendingReplacement ? <div class="workspace-generation-progress" role="status">');
    expect(app).not.toContain('setStatusMessage(`Generating');
    for (const workspace of [grid, sudoku, solitaire, jigsaw, imageTiles]) {
      expect(workspace).toContain("pendingReplacement={isGenerating &&");
      expect(workspace).not.toContain("<span>{statusMessage}</span>");
    }
  });

  it("suspends every mounted puzzle surface while replacement generation runs", () => {
    expect(grid).toContain("inert={isGenerating}");
    expect(sudoku).toContain('class="sudoku-play-composition" inert={isGenerating}');
    expect(solitaire).toContain("inert={isGenerating}");
    expect(jigsaw).toContain("inert={isGenerating}");
    expect(imageTiles).toContain("inert={isGenerating}");
    expect(grid).toContain("disabled={isSolved || isGenerating}");
    expect(sudoku).toContain("enabled: Boolean(sudokuPuzzle && !isSolved && !isGenerating)");
  });

  it("blocks domain mutations before updated disabled props are rendered", () => {
    expect(app).toContain("if (!generation.hasActiveRequest()) grid.handleGridCellInput(");
    expect(app).toContain("if (!generation.hasActiveRequest()) solitaire.handleCardClick(");
    expect(app).toContain("if (generation.hasActiveRequest() || puzzle?.kind !==");
    expect(imagePreview).toContain("if (interactionSuspended || isSolved) return;");
  });

  it("cancels active Jigsaw dragging instead of committing in-flight moves", () => {
    expect(jigsaw).toContain("inputSuspended={isGenerating}");
    expect(jigsawPreview).toContain("cancelJigsawDragAction(activeDrag)");
    expect(jigsawPreview).toContain("if (inputSuspendedRef.current) return;");
    expect(jigsawPreview).toContain("if (inputSuspendedRef.current) {\n      cancelDrag(event);");
  });
});
