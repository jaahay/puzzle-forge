import { parseCrosswordClueBank } from "./clues";
import { CrosswordVocabulary } from "./construction";
import type { CrosswordAnswer } from "./model";

export const prepareCrosswordBank = (value: unknown): CrosswordVocabulary => {
  const byLength = new Map<number, CrosswordAnswer[]>();
  for (const record of parseCrosswordClueBank(value)) {
    const length = record.answer.length;
    const group = byLength.get(length) ?? [];
    group.push(record);
    byLength.set(length, group);
  }
  return new CrosswordVocabulary(byLength);
};

let pending: Promise<CrosswordVocabulary> | undefined;

// Only the generation worker loads the compiled bank, and failures may retry.
export const loadCrosswordBank = (): Promise<CrosswordVocabulary> => {
  if (pending) return pending;
  pending = fetch(`${import.meta.env.BASE_URL}lexicon/crossword/mini-clues.json`).then(async response => {
    if (!response.ok) throw new Error("Crossword clue bank could not be loaded.");
    return prepareCrosswordBank(await response.json());
  }).catch((reason: unknown) => {
    pending = undefined;
    throw reason;
  });
  return pending;
};
