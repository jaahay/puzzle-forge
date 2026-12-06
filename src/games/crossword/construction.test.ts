import { describe, expect, it } from "vitest";
import { createRandom } from "../shared";
import { buildCrosswordTopology, isCrosswordMaskValid, type CrosswordAnswer } from "./model";
import { areNearDuplicateCrosswordAnswers, fillCrosswordTopology, findCrosswordFill, generateCrosswordTopologies, shuffleCrosswordCandidates } from "./construction";

const record = (answer: string): CrosswordAnswer => ({
  answer,
  senses: [{ meaning: "Test fixture", topics: ["test"], clues: ["Test clue"] }],
});
const byLength = (answers: readonly string[]) => {
  const map = new Map<number, CrosswordAnswer[]>();
  for (const answer of answers) {
    const records = map.get(answer.length) ?? [];
    records.push(record(answer));
    map.set(answer.length, records);
  }
  return map;
};

describe("Rectangular Crossword construction", () => {
  it("fills a rectangular, fully checked layout using approved-length candidates", () => {
    const topology = buildCrosswordTopology([
      "#...#", "....#", ".....", ".....", "#....", "#...#",
    ]);
    // A known compatible spelling inventory from the construction investigation.
    const bank = byLength(["TOR", "TAILOR", "ONSALE", "RELIEF", "MANE", "MAP", "AISLE", "END", "PLAIN", "OLED", "REF"]);
    const result = fillCrosswordTopology(topology, bank, { remaining: 100_000 });
    expect(result).not.toBeNull();
    const fill = result!;
    expect(fill.solution).toHaveLength(30);
    expect(fillCrosswordTopology(topology, bank, { remaining: 100_000 })).toEqual(fill);
    topology.entries.forEach((entry, index) => {
      expect(entry.cells.map(cell => fill.solution[cell]).join("")).toBe(fill.answers[index].answer);
    });
    expect(new Set(fill.answers.map(value => value.answer)).size).toBe(topology.entries.length);
    expect(fill.answers.some((value, index) =>
      fill.answers.slice(index + 1).some(other => areNearDuplicateCrosswordAnswers(value.answer, other.answer)))).toBe(false);
    expect([...fill.solution].map(letter => letter === "#")).toEqual(topology.blocks);
  });

  it("fails explicitly for missing domains, incompatible crossings and exhausted work", () => {
    const topology = buildCrosswordTopology(["...", "...", "..."]);
    expect(fillCrosswordTopology(topology, byLength(["AAA", "BBB"]), { remaining: 10_000 })).toBeNull();
    expect(fillCrosswordTopology(topology, byLength(["CAT", "DOG", "PIG", "HEN", "COW", "EMU"]), { remaining: 0 })).toBeNull();
    expect(fillCrosswordTopology(topology, byLength(["FOUR"]), { remaining: 10_000 })).toBeNull();
    // There are enough distinct entries, but they cannot cross consistently.
    expect(fillCrosswordTopology(topology, byLength(["AAA", "BBB", "CCC", "DDD", "EEE", "FFF"]), { remaining: 10_000 })).toBeNull();
  });

  it("creates deterministic valid candidate geometries for even and rectangular sizes", () => {
    const lengths = new Set(Array.from({ length: 13 }, (_, index) => index + 3));
    for (const [width, height] of [[5, 6], [6, 7], [7, 6], [8, 9], [12, 15]]) {
      const make = () => generateCrosswordTopologies(width, height, lengths, createRandom("geometry")).next().value;
      const topology = make();
      expect(topology).toBeDefined();
      expect(topology).toEqual(make());
      expect(topology.width).toBe(width);
      expect(topology.height).toBe(height);
      const rows = Array.from({ length: height }, (_, row) =>
        topology.blocks.slice(row * width, (row + 1) * width).map((block: boolean) => block ? "#" : ".").join(""));
      expect(buildCrosswordTopology(rows)).toEqual(topology);
      expect(topology.blocks.some(Boolean)).toBe(true);
    }
  });

  it("does not return geometries with unsupported entry lengths", () => {
    expect([...generateCrosswordTopologies(6, 7, new Set([20]), createRandom("unsupported"), 8)]).toEqual([]);
  });
});

describe("Crossword search correctness", () => {
  it("agrees with exhaustive row enumeration on small independent word-square cases", () => {
    // Exhaustively choose three distinct Across words; the Down words are
    // then determined. This oracle does not use the production propagator.
    const topology = buildCrosswordTopology(["...", "...", "..."]);
    const alphabet = "ABC";
    const universe = [...alphabet].flatMap(a => [...alphabet].flatMap(b =>
      [...alphabet].map(c => a + b + c)));
    const exhaustive = (words: readonly string[]) => {
      const vocabulary = new Set(words);
      for (const a of words) for (const b of words) for (const c of words) {
        const down = [0, 1, 2].map(i => a[i] + b[i] + c[i]);
        if (down.every(word => vocabulary.has(word)) &&
            new Set([a, b, c, ...down]).size === 6) return true;
      }
      return false;
    };
    const random = createRandom("exhaustive-crossword-oracle");
    let satisfiable = 0;
    let unsatisfiable = 0;
    for (let trial = 0; trial < 80; trial++) {
      const words = shuffleCrosswordCandidates(universe, random).slice(0, 6 + trial % 11);
      const expected = exhaustive(words);
      if (expected) satisfiable++;
      else unsatisfiable++;
      const budget = { remaining: 1_000_000 };
      const result = fillCrosswordTopology(topology, byLength(words), budget);
      expect(Boolean(result)).toBe(expected);
      expect(budget.remaining).toBeGreaterThan(0);
      if (result) {
        expect(new Set(result.answers.map(record => record.answer)).size).toBe(6);
        topology.entries.forEach((entry, index) => {
          expect(entry.cells.map(cell => result.solution[cell]).join("")).toBe(result.answers[index].answer);
        });
      }
    }
    expect(satisfiable).toBeGreaterThan(0);
    expect(unsatisfiable).toBeGreaterThan(0);
  });

  it("rejects forced spelling variants across different entry lengths", () => {
    const topology = buildCrosswordTopology(["...", "...", "...", "..."]);
    // This bank can fill the grid as CAT/ARE/TOP/SEE with columns
    // CATS/AROE/TEPE, but every distinct fill must use CAT and CATS.
    const bank = byLength(["CAT", "ARE", "TOP", "SEE", "CATS", "AROE", "TEPE"]);
    const budget = { remaining: 100_000 };
    expect(fillCrosswordTopology(topology, bank, budget)).toBeNull();
    expect(budget.remaining).toBeGreaterThan(0);
  });

  it("distinguishes an exhausted portfolio from a valid fill in a later layout", () => {
    const impossible = buildCrosswordTopology(["....", "....", "....", "...."]);
    const possible = buildCrosswordTopology(["...", "...", "..."]);
    const bank = byLength(["ABC", "DEF", "GHI", "ADG", "BEH", "CFI"]);
    const budget = { remaining: 100_000 };
    const result = findCrosswordFill([impossible, possible], bank, budget, 50_000);
    expect(result?.topology).toEqual(possible);
    expect(budget.remaining).toBeLessThan(100_000);
    expect(budget.remaining).toBeGreaterThan(0);
    const small = { remaining: 1 };
    expect(findCrosswordFill([possible], bank, small, 50_000)).toBeNull();
    expect(small.remaining).toBe(0);
    expect(() => findCrosswordFill([possible], bank, { remaining: Infinity }, 50_000)).toThrow();
    expect(() => fillCrosswordTopology(possible, bank, { remaining: -1 })).toThrow();
  });

  it("uses a finite portfolio of distinct geometries that span their requested dimensions", () => {
    const lengths = new Set([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const [width, height] of [[5, 6], [6, 7], [9, 9], [12, 10]]) {
      const layouts = [...generateCrosswordTopologies(width, height, lengths, createRandom("portfolio"), 16)];
      expect(layouts.length).toBeGreaterThan(1);
      expect(layouts.length).toBeLessThanOrEqual(16);
      expect(new Set(layouts.map(topology => topology.blocks.join(","))).size).toBe(layouts.length);
      for (const topology of layouts) {
        expect(isCrosswordMaskValid(topology.blocks, width, height)).toBe(true);
        expect(topology.blocks.slice(0, width).some(block => !block)).toBe(true);
        expect(topology.blocks.slice(-width).some(block => !block)).toBe(true);
        expect(topology.blocks.some((block, cell) => !block && cell % width === 0)).toBe(true);
        expect(topology.blocks.some((block, cell) => !block && cell % width === width - 1)).toBe(true);
        expect(topology.entries.every(entry => lengths.has(entry.cells.length))).toBe(true);
      }
    }
    expect([...generateCrosswordTopologies(5, 6, lengths, createRandom("empty"), 0)]).toEqual([]);
    expect(() => [...generateCrosswordTopologies(5, 6, lengths, createRandom("bad"), Infinity)]).toThrow();
  });
});
