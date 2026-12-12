import { createRandom } from "../shared";
import type { CrosswordAnswer, CrosswordSense } from "./model";

const text = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value === value.trim();
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.every(text)
  && new Set(value).size === value.length;

// Normalize the in-memory bank for seeded play. Editorial meanings and
// topic tags are validated by the offline compiler, not used by the player.
export const parseCrosswordClueBank = (value: unknown): CrosswordAnswer[] => {
  if (!Array.isArray(value) || !value.length) throw new Error("Crossword clue bank is empty.");
  const seen = new Set<string>();
  const answers: CrosswordAnswer[] = [];
  for (const record of value) {
    if (!record || typeof record !== "object"
        || typeof record.answer !== "string" || !/^[A-Z]{3,}$/.test(record.answer)
        || seen.has(record.answer) || !Array.isArray(record.senses) || !record.senses.length) {
      throw new Error("Malformed or duplicate Crossword answer.");
    }
    const clues = new Set<string>();
    const senses: CrosswordSense[] = [];
    for (const sense of record.senses) {
      if (!sense || typeof sense !== "object" || !strings(sense.clues)
          || sense.clues.some((clue: string) => clues.has(clue))) {
        throw new Error("Malformed or duplicate Crossword clue.");
      }
      sense.clues.forEach((clue: string) => clues.add(clue));
      senses.push({ clues: [...sense.clues].sort(compare) });
    }
    seen.add(record.answer);
    // Groups have disjoint clues, so their least clue defines a total order.
    answers.push({ answer: record.answer, senses: senses.sort((a, b) => compare(a.clues[0], b.clues[0])) });
  }
  return answers.sort((a, b) => compare(a.answer, b.answer));
};

// Static wire format: [answer, [clues for sense A, clues for sense B, ...]].
export const decodeCrosswordLengthBank = (value: unknown, length: number): CrosswordAnswer[] => {
  if (!Array.isArray(value)) throw new Error("Malformed Crossword clue bank.");
  if (!value.length) return [];
  const records = value.map(row => {
    if (!Array.isArray(row) || row.length !== 2 || !Array.isArray(row[1])) {
      throw new Error("Malformed Crossword clue bank record.");
    }
    return { answer: row[0], senses: row[1].map(clues => ({ clues })) };
  });
  const answers = parseCrosswordClueBank(records);
  if (answers.some(record => record.answer.length !== length)) {
    throw new Error(`Crossword clue bank contains an incorrect answer length: ${length}.`);
  }
  return answers;
};

// Compare whole wording, not shared topics or substrings. In a longer
// formulation, a single regular plural/verb inflection may disguise repetition.
const clueTokens = (clue: string): string[] => clue.toUpperCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const repeatsClue = (a: readonly string[], b: readonly string[]): boolean => {
  if (!a.length || a.length !== b.length) return false;
  let changes = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    const [short, long] = a[i].length < b[i].length ? [a[i], b[i]] : [b[i], a[i]];
    if (a.length < 4 || short.length < 3 || ++changes > 1 ||
        (long !== short + "S" && long !== short + "ES")) return false;
  }
  return true;
};

// Keep the original independently seeded sense and formulation unless a
// same-sense alternative removes repetition without creating another pair.
// This bounded pass is a preference, not an editorial validity requirement.
export const selectCrosswordClues = (records: readonly CrosswordAnswer[], seed: string): string[] => {
  const chosen = records.map(record => {
    const random = createRandom(seed + ":clue:" + record.answer);
    const { clues } = record.senses[Math.floor(random() * record.senses.length)];
    const index = Math.floor(random() * clues.length);
    return { clues, index, tokens: clueTokens(clues[index]) };
  });
  for (let i = 0; i < chosen.length; i++) {
    const item = chosen[i];
    if (item.clues.length < 2) continue;
    const conflicts = (tokens: readonly string[]) =>
      chosen.map((other, j) => i !== j && repeatsClue(tokens, other.tokens));
    const before = conflicts(item.tokens);
    let best = before.filter(Boolean).length;
    if (!best) continue;
    const start = item.index;
    for (let offset = 1; offset < item.clues.length; offset++) {
      const index = (start + offset) % item.clues.length;
      const tokens = clueTokens(item.clues[index]);
      const after = conflicts(tokens);
      const count = after.filter(Boolean).length;
      if (count < best && after.every((conflict, j) => !conflict || before[j])) {
        item.index = index;
        item.tokens = tokens;
        best = count;
        if (!best) break;
      }
    }
  }
  return chosen.map(item => item.clues[item.index]);
};
