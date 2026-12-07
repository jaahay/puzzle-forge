import { readFileSync } from "node:fs";

// Test-only loading of the exact published static assets.
export const readCrosswordTestBank = (maximumLength = 5): unknown[] =>
  Array.from({ length: maximumLength - 2 }, (_, index) =>
    JSON.parse(readFileSync(new URL(`../../../public/lexicon/crossword/banks/${index + 3}.json`, import.meta.url), "utf8")) as unknown[]).flat();
