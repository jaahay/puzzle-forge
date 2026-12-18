import { decodeCrosswordLengthBank, parseCrosswordClueBank } from "./clues";
import { CrosswordVocabulary } from "./construction";
import { isCrosswordDimension, type CrosswordAnswer } from "./model";

export const prepareCrosswordBank = (value: unknown, familiarity?: ReadonlyMap<string, number>): CrosswordVocabulary => {
  const byLength = new Map<number, CrosswordAnswer[]>();
  for (const record of parseCrosswordClueBank(value)) {
    const length = record.answer.length;
    const group = byLength.get(length) ?? [];
    group.push(record);
    byLength.set(length, group);
  }
  return new CrosswordVocabulary(byLength, familiarity);
};

// Cache each immutable length group independently. Prepared vocabulary views
// share the same records and their lazy positional indexes across requests.
const pendingByLength = new Map<number, Promise<readonly CrosswordAnswer[]>>();

const loadLength = (length: number): Promise<readonly CrosswordAnswer[]> => {
  const existing = pendingByLength.get(length);
  if (existing) return existing;
  const pending = fetch(`${import.meta.env.BASE_URL}lexicon/crossword/banks/${length}.json`).then(async response => {
    if (!response.ok) throw new Error(`Crossword clue bank for length ${length} could not be loaded.`);
    return decodeCrosswordLengthBank(await response.json(), length);
  }).catch((reason: unknown) => {
    pendingByLength.delete(length);
    throw reason;
  });
  pendingByLength.set(length, pending);
  return pending;
};

// The two pinned familiarity bands are descriptive evidence, not eligibility.
export const decodeCrosswordFamiliarity = (value: unknown): ReadonlyMap<string, number> => {
  if (!Array.isArray(value) || value.length !== 2) throw new Error("Malformed Crossword familiarity asset.");
  const tiers = new Map<string, number>();
  for (let tier = 0; tier < value.length; tier++) {
    const words = value[tier];
    if (!Array.isArray(words)) throw new Error("Malformed Crossword familiarity asset.");
    for (const word of words) {
      if (typeof word !== "string" || !/^[A-Z]{3,15}$/.test(word) || tiers.has(word)) {
        throw new Error("Malformed Crossword familiarity asset.");
      }
      tiers.set(word, tier);
    }
  }
  return tiers;
};

let pendingFamiliarity: Promise<ReadonlyMap<string, number>> | undefined;
const loadFamiliarity = (): Promise<ReadonlyMap<string, number>> => {
  if (!pendingFamiliarity) pendingFamiliarity = fetch(`${import.meta.env.BASE_URL}lexicon/crossword/familiarity.json`)
    .then(async response => {
      if (!response.ok) throw new Error("Crossword familiarity asset could not be loaded.");
      return decodeCrosswordFamiliarity(await response.json());
    }).catch((reason: unknown) => {
      pendingFamiliarity = undefined;
      throw reason;
    });
  return pendingFamiliarity;
};

// Snapshot only the requested lengths, independent of previously played sizes.
export const loadCrosswordBank = async (width: number, height: number): Promise<CrosswordVocabulary> => {
  if (!isCrosswordDimension(width) || !isCrosswordDimension(height)) throw new Error("Invalid Crossword dimensions.");
  const lengths = Array.from({ length: Math.max(width, height) - 2 }, (_, index) => index + 3);
  const [groups, familiarity] = await Promise.all([
    Promise.all(lengths.map(async length => [length, await loadLength(length)] as const)),
    loadFamiliarity(),
  ]);
  const byLength = new Map(groups.filter(([, records]) => records.length > 0));
  if (!byLength.size) throw new Error("Crossword clue bank is empty.");
  return new CrosswordVocabulary(byLength, familiarity);
};
