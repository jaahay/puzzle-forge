import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildCrosswordTopology } from "./model";
import { decodeCrosswordFamiliarity, prepareCrosswordBank } from "./bank";
import { createCrosswordSearchOrder } from "./construction";
import { preferFamiliarCrosswordFill } from "./fillQuality";
import { generateCrossword, areNearDuplicateCrosswordAnswers } from "./generate";
import { createRandom } from "../shared";
import { readCrosswordTestBank } from "./testBank";

const seed = "crossword:5x5:review-a";
const primaryRows = ["##BRR", "#HIHO", "OUTIE", "WREN#", "ELSE#"];
const alternativeRows = ["##TOO", "#BIND", "SOLID", "UNDO#", "BEEN#"];
const fixture = (shorthand = false) => {
  const topology = buildCrosswordTopology(primaryRows.map(row => row.replace(/[A-Z]/g, ".")));
  const answersFor = (rows: readonly string[], alternate: boolean) =>
    topology.entries.map(entry => {
      const answer = entry.cells.map(cell => rows.join("")[cell]).join("");
      return { answer, senses: [{ clues: [alternate && shorthand && answer.length <= 4
        ? "Abbreviation for fixture " + answer : "Fixture clue " + answer] }] };
    });
  const answers = answersFor(primaryRows, false);
  const alternatives = answersFor(alternativeRows, true);
  const records = [...new Map([...answers, ...alternatives].map(record => [record.answer, record])).values()];
  const familiarity = new Map(alternatives.map(record => [record.answer, 0]));
  return {
    primary: { topology, solution: primaryRows.join(""), answers },
    vocabulary: prepareCrosswordBank(records, familiarity),
    familiarity,
  };
};

describe("Familiarity-guided Crossword refill", () => {
  it("preserves the complete candidate permutation while preferring known answers", () => {
    const { vocabulary, familiarity } = fixture();
    const order = createCrosswordSearchOrder(vocabulary, length => createRandom(seed + length),
      answer => 0.7 * (familiarity.get(answer) ?? 2));
    for (const [length, records] of vocabulary.byLength) {
      const { ranks, priorities } = order(length);
      expect([...ranks].sort((a, b) => a - b)).toEqual(records.map((_, rank) => rank));
      ranks.forEach((rank, priority) => expect(priorities[rank]).toBe(priority));
      const lastKnown = ranks.reduce((last, rank, index) => familiarity.has(records[rank].answer) ? index : last, -1);
      const firstUnknown = ranks.findIndex(rank => !familiarity.has(records[rank].answer));
      if (lastKnown >= 0 && firstUnknown >= 0) expect(lastKnown).toBeLessThan(firstUnknown);
      expect(order(length)).toBe(order(length));
    }
  });

  it("adopts a more approachable viable refill without changing geometry", () => {
    const { primary, vocabulary, familiarity } = fixture();
    const budget = { remaining: 3_000_000 };
    const result = preferFamiliarCrosswordFill(primary, vocabulary, budget, 3_000_000, seed);
    expect(result.topology).toEqual(primary.topology);
    expect(result.solution).toBe(alternativeRows.join(""));
    expect(result.answers.every(record => familiarity.has(record.answer))).toBe(true);
    expect(budget.remaining).toBeLessThan(3_000_000);
    expect(budget.remaining).toBeGreaterThanOrEqual(0);
    const repeat = preferFamiliarCrosswordFill(primary, vocabulary, { remaining: 3_000_000 }, 3_000_000, seed);
    expect(repeat).toEqual(result);
  });

  it("keeps the primary when the refill increases explicitly indicated shorthand", () => {
    const { primary, vocabulary } = fixture(true);
    const budget = { remaining: 3_000_000 };
    expect(preferFamiliarCrosswordFill(primary, vocabulary, budget, 3_000_000, seed)).toBe(primary);
    expect(budget.remaining).toBeLessThan(3_000_000);
  });

  it("keeps the primary when the allowance is absent or exhausted", () => {
    const { primary, vocabulary } = fixture();
    const empty = { remaining: 0 };
    expect(preferFamiliarCrosswordFill(primary, vocabulary, empty, 3_000_000, seed)).toBe(primary);
    const tiny = { remaining: 100 };
    expect(preferFamiliarCrosswordFill(primary, vocabulary, tiny, 1, seed)).toBe(primary);
    expect(tiny.remaining).toBe(99);
  });

  it("integrates the published evidence without changing geometry or clue eligibility", () => {
    const records = readCrosswordTestBank();
    const familiarity = decodeCrosswordFamiliarity(JSON.parse(readFileSync(
      new URL("../../../public/lexicon/crossword/familiarity.json", import.meta.url), "utf8")));
    const original = generateCrossword("review-a", 5, 5, records);
    const result = generateCrossword("review-a", 5, 5, prepareCrosswordBank(records, familiarity));
    expect(result.blocks).toEqual(original.blocks);
    expect(result.checksum).toBe(JSON.stringify(["crossword", 5, 5, result.solution]));
    const words = result.entries.map(entry => entry.cells.map(cell => result.solution[cell]).join(""));
    expect(new Set(words).size).toBe(words.length);
    expect(words.some((word, i) => words.slice(i + 1).some(other => areNearDuplicateCrosswordAnswers(word, other)))).toBe(false);
    result.entries.forEach((entry, i) => expect(records.find(record => record.answer === words[i])?.senses
      .some(sense => sense.clues.includes(entry.clue))).toBe(true));
    expect(generateCrossword("review-a", 5, 5, prepareCrosswordBank([...records].reverse(), familiarity))).toEqual(result);
  });
});
