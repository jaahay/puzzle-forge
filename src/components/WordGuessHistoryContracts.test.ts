import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workspaceSource = readFileSync(new URL("./GridPuzzleWorkspace.tsx", import.meta.url), "utf8");
const gameSource = readFileSync(new URL("./WordGuessGame.tsx", import.meta.url), "utf8");

describe("Word Guess history integration", () => {
  it("exposes shared crown history controls with live availability", () => {
    expect(workspaceSource).toContain("isNonogram || isFutoshiki || isCalcudoku || isWordGuess");
    expect(workspaceSource).toContain("canUndoNow={canUndoGridNow}");
    expect(workspaceSource).toContain("canRedoNow={canRedoGridNow}");
    expect(workspaceSource).toContain("onCommitCurrentGuess={onCommitGridHistory}");
  });

  it("makes an accepted submitted guess an irreversible history boundary", () => {
    const submitIndex = gameSource.indexOf("onSubmitGuess();");
    const commitIndex = gameSource.indexOf("onCommitCurrentGuess();", submitIndex);

    expect(submitIndex).toBeGreaterThan(-1);
    expect(commitIndex).toBeGreaterThan(submitIndex);
    expect(gameSource.slice(0, submitIndex)).toContain("getWordGuessRejection(guess, answer, submittedGuesses, wordBank, requireConsistentGuesses)");
    expect(gameSource.slice(0, submitIndex)).toMatch(/if \(rejectionMessage\) \{[\s\S]*?return;/);
  });

  it("resumes the puzzle's consistency preference and preserves it on Retry", () => {
    expect(gameSource).toContain("setRequireConsistentGuesses(saved.requireConsistentGuesses === true)");
    const reset = gameSource.slice(gameSource.indexOf("const resetGame ="), gameSource.indexOf("const onKeyDown"));
    expect(reset).toContain("requireConsistentGuesses,");
    expect(reset).not.toContain("setRequireConsistentGuesses(false)");
  });

  it("does not manufacture reversible submitted guesses while restoring saved progress", () => {
    expect(gameSource).toContain("let restoredCellInput = false;");
    expect(gameSource).toContain("if (restoredCellInput) onCommitCurrentGuess();");
  });
});
