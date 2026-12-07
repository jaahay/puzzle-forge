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
