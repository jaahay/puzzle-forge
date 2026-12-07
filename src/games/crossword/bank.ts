import { parseCrosswordClueBank } from "./clues";
import { CrosswordVocabulary } from "./construction";
import { isCrosswordDimension, type CrosswordAnswer } from "./model";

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

// Cache each immutable length group independently. Prepared vocabulary views
// share the same records and their lazy positional indexes across requests.
const pendingByLength = new Map<number, Promise<readonly CrosswordAnswer[]>>();

const loadLength = (length: number): Promise<readonly CrosswordAnswer[]> => {
  const existing = pendingByLength.get(length);
  if (existing) return existing;
  const pending = fetch(`${import.meta.env.BASE_URL}lexicon/crossword/banks/${length}.json`).then(async response => {
    if (!response.ok) throw new Error(`Crossword clue bank for length ${length} could not be loaded.`);
    const value: unknown = await response.json();
    if (Array.isArray(value) && value.length === 0) return [];
    const records = parseCrosswordClueBank(value);
    if (records.some(record => record.answer.length !== length)) {
      throw new Error(`Crossword clue bank contains an incorrect answer length: ${length}.`);
    }
    return records;
  }).catch((reason: unknown) => {
    pendingByLength.delete(length);
    throw reason;
  });
  pendingByLength.set(length, pending);
  return pending;
};

// Snapshot only the requested lengths, independent of previously played sizes.
export const loadCrosswordBank = async (width: number, height: number): Promise<CrosswordVocabulary> => {
  if (!isCrosswordDimension(width) || !isCrosswordDimension(height)) throw new Error("Invalid Crossword dimensions.");
  const lengths = Array.from({ length: Math.max(width, height) - 2 }, (_, index) => index + 3);
  const groups = await Promise.all(lengths.map(async length => [length, await loadLength(length)] as const));
  const byLength = new Map(groups.filter(([, records]) => records.length > 0));
  if (!byLength.size) throw new Error("Crossword clue bank is empty.");
  return new CrosswordVocabulary(byLength);
};
