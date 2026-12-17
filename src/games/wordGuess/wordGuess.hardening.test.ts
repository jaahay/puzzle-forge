import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { scoreWordGuess } from "./feedback";
import { generateWordGuess } from "./generate";
import { parseWordGuessBank } from "./words";
import { readWordGuessProgress, writeWordGuessProgress } from "./progress";

const withMockStorage = (testBody: (storage: Map<string, string>) => void) => {
  const storage = new Map<string, string>();
  const originalWindow = globalThis.window;

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
      },
    },
  });

  try {
    testBody(storage);
  } finally {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: originalWindow,
    });
  }
};

describe("Word Guess hardening", () => {
  it("handles duplicate letters with exact remaining-letter accounting", () => {
    expect(scoreWordGuess("BALMY", "ALLEY")).toEqual(["present", "absent", "correct", "absent", "correct"]);
    expect(scoreWordGuess("APPLE", "PAPER")).toEqual(["present", "present", "correct", "present", "absent"]);
    expect(scoreWordGuess("SHEEP", "PEELS")).toEqual(["present", "present", "correct", "absent", "present"]);
  });

  it("generates the same answer and layout for the same seed and explicit answer pool", () => {
    const bank = parseWordGuessBank(readFileSync(new URL("../../../public/lexicon/word-guess/banks/5.json", import.meta.url), "utf8"), 5);
    const request = {
      puzzleId: "word-guess" as const,
      seed: "repeatable-word-seed",
      width: 5,
      height: 6,
    };
    const first = generateWordGuess(request, bank.answers);
    const second = generateWordGuess(request, bank.answers);

    expect(first.id).toBe(second.id);
    expect(first.answerKey).toEqual(second.answerKey);
    expect(first.checksum).toContain(first.answerKey!.join(""));
    expect(first.width).toBe(5);
    expect(first.height).toBe(6);
    expect(first.cells).toHaveLength(30);
    expect(bank.answers).toContain(first.answerKey!.join(""));
    expect(() => generateWordGuess(request, ["NO"])).toThrow("matching answer pool");
  });

  it("persists submitted guesses separately from active row input", () => {
    withMockStorage(() => {
      writeWordGuessProgress({
        puzzleId: "word-guess-5x6-progress",
        baselineChecksum: "word-guess-test",
        wordLength: 5,
        maxGuesses: 6,
        guesses: ["SLATE"],
        currentInput: "CR",
        status: "playing",
      });

      expect(readWordGuessProgress("word-guess-5x6-progress", "word-guess-test")).toEqual({
        puzzleId: "word-guess-5x6-progress",
        baselineChecksum: "word-guess-test",
        wordLength: 5,
        maxGuesses: 6,
        guesses: ["SLATE"],
        currentInput: "CR",
        status: "playing",
      });
    });
  });

  it("round-trips the puzzle's optional consistency preference", () => {
    withMockStorage((storage) => {
      const progress = {
        puzzleId: "word-guess-5x6-preference",
        baselineChecksum: "word-guess-test",
        wordLength: 5,
        maxGuesses: 6,
        guesses: ["SLATE"],
        status: "playing" as const,
      };
      for (const requireConsistentGuesses of [true, false]) {
        writeWordGuessProgress({ ...progress, requireConsistentGuesses });
        expect(readWordGuessProgress(progress.puzzleId, progress.baselineChecksum)).toEqual({ ...progress, requireConsistentGuesses });
      }
      writeWordGuessProgress(progress);
      expect(readWordGuessProgress(progress.puzzleId, progress.baselineChecksum)?.requireConsistentGuesses).toBeUndefined();
      storage.set(`puzzle-forge:word-guess:${progress.puzzleId}`, JSON.stringify({ ...progress, requireConsistentGuesses: "yes" }));
      expect(readWordGuessProgress(progress.puzzleId, progress.baselineChecksum)).toBeNull();
    });
  });

  it("ignores malformed active row input in stored progress", () => {
    withMockStorage((storage) => {
      storage.set(
        "puzzle-forge:word-guess:bad-current-input",
        JSON.stringify({
          puzzleId: "bad-current-input",
          baselineChecksum: "valid-checksum",
          wordLength: 5,
          maxGuesses: 6,
          guesses: ["SLATE"],
          currentInput: 3,
          status: "playing",
        }),
      );

      expect(readWordGuessProgress("bad-current-input")).toBeNull();
    });
  });
});
