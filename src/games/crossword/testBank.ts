import { readFileSync } from "node:fs";
import { decodeCrosswordLengthBank } from "./clues";
import type { CrosswordAnswer } from "./model";

// Test-only loading of the exact published static assets.
export const readCrosswordTestBank = (maximumLength = 5): CrosswordAnswer[] =>
  Array.from({ length: maximumLength - 2 }, (_, index) => {
    const length = index + 3;
    return decodeCrosswordLengthBank(JSON.parse(readFileSync(new URL(`../../../public/lexicon/crossword/banks/${length}.json`, import.meta.url), "utf8")), length);
  }).flat();
