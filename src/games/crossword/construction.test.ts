import { describe, expect, it } from "vitest";
import { createRandom } from "../shared";
import { buildCrosswordTopology, isCrosswordMaskValid, type CrosswordAnswer } from "./model";
import { areNearDuplicateCrosswordAnswers, fillCrosswordTopology, findCrosswordFill, generateCrosswordTopologies, describeCrosswordTopology, shuffleCrosswordCandidates } from "./construction";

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
      expect(layouts.length).toBeLessThanOrEqual(17); // blocked attempts plus one open candidate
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

describe("Construction portfolio recovery", () => {
  it("tries a legal open mask even if blocked masks exist but cannot be filled", () => {
    const bank = byLength(["ZZZ", "ABCD", "EFGH", "IJKL", "MNOP", "AEIM", "BFJN", "CGKO", "DHLP"]);
    const layouts = [...generateCrosswordTopologies(4, 4, new Set(bank.keys()), createRandom("open-fallback-review"), 64)];
    expect(layouts.some(layout => layout.blocks.some(Boolean))).toBe(true);
    expect(layouts.filter(layout => layout.blocks.every(block => !block))).toHaveLength(1);
    const attempts: string[] = [];
    const result = findCrosswordFill(layouts, bank, { remaining: 100_000 }, 10_000,
      attempt => attempts.push(attempt.outcome));
    expect(result?.topology.blocks.every(block => !block)).toBe(true);
    expect(attempts[0]).toBe("contradiction");
    expect(attempts.at(-1)).toBe("filled");
  });

  it("continues after an actual per-layout budget exhaustion", () => {
    const hard = buildCrosswordTopology(["....", "....", "....", "...."]);
    const easy = buildCrosswordTopology(["...", "...", "..."]);
    const alphabet = "ABCDEFGH";
    const four = [...alphabet].flatMap(a => [...alphabet].flatMap(b => [...alphabet].map(c => a + b + c + "X")));
    const bank = byLength(["ABC", "DEF", "GHI", "ADG", "BEH", "CFI", ...four]);
    const outcomes: string[] = [];
    const budget = { remaining: 1_000 };
    const result = findCrosswordFill([hard, easy], bank, budget, 500, attempt => outcomes.push(attempt.outcome));
    expect(outcomes).toEqual(["budget-exhausted", "filled"]);
    expect(result?.topology).toEqual(easy);
    expect(budget.remaining).toBeGreaterThan(0);
  });

  it("deepens an exhausted layout only after the fresh portfolio is exhausted", () => {
    const topology = buildCrosswordTopology(["...", "...", "..."]);
    const bank = byLength(["ABC", "DEF", "GHI", "ADG", "BEH", "CFI"]);
    const outcomes: string[] = [];
    const budget = { remaining: 300 };
    const result = findCrosswordFill([topology], bank, budget, 80, attempt => outcomes.push(attempt.outcome));
    expect(outcomes).toEqual(["budget-exhausted", "filled"]);
    expect(result?.solution).toBeDefined();
    expect(budget.remaining).toBeGreaterThan(0);
    // No pointless restart when the available allowance cannot improve on
    // the exhausted attempt; it would explore precisely the same prefix.
    const small = { remaining: 150 };
    const retries: string[] = [];
    expect(findCrosswordFill([topology], bank, small, 80, attempt => retries.push(attempt.outcome))).toBeNull();
    expect(retries).toEqual(["budget-exhausted"]);
    expect(small.remaining).toBe(70);
  });

  it("charges even immediate contradictions and stops requesting more layouts when exhausted", () => {
    const topology = buildCrosswordTopology(["...", "...", "..."]);
    let yielded = 0;
    function* layouts() {
      while (true) { yielded++; yield topology; }
    }
    const budget = { remaining: 3 };
    expect(findCrosswordFill(layouts(), byLength(["CAT"]), budget, 3)).toBeNull();
    expect(yielded).toBe(3);
    expect(budget.remaining).toBe(0);
  });

  it("measures dense crossing regions consistently across transposed masks", () => {
    const open = buildCrosswordTopology([".....", ".....", ".....", "....."]);
    expect(describeCrosswordTopology(open).denseWindowFraction).toBe(1);
    expect(describeCrosswordTopology(open).middleFraction).toBe(1);
    const rows = ["#...#", "....#", ".....", ".....", "#....", "#...#"];
    const original = buildCrosswordTopology(rows);
    const transposed = buildCrosswordTopology(Array.from({ length: rows[0].length }, (_, col) =>
      rows.map(row => row[col]).join("")));
    expect(describeCrosswordTopology(original)).toEqual(describeCrosswordTopology(transposed));
    expect(describeCrosswordTopology(original).denseWindowFraction).toBeLessThan(1);
    expect(describeCrosswordTopology(buildCrosswordTopology(["...", "...", "..."])).denseWindowFraction).toBe(0);
  });

  it("describes topology without inventing an editorial quality verdict", () => {
    const topology = buildCrosswordTopology(["#...#", "....#", ".....", ".....", "#....", "#...#"]);
    const stats = describeCrosswordTopology(topology);
    expect(stats.openFraction).toBe(topology.blocks.filter(block => !block).length / topology.blocks.length);
    expect(stats.rotationallySymmetric).toBe(true);
    expect(Object.values(stats.entryLengths).reduce((a, b) => a + b, 0)).toBe(topology.entries.length);
  });

  it("agrees with an independent Across-only enumerator on mixed-length blocked masks", () => {
    const topology = buildCrosswordTopology(["#...", "....", "....", "...."]);
    const across = topology.entries.filter(entry => entry.direction === "across");
    const down = topology.entries.filter(entry => entry.direction === "down");
    const random = createRandom("blocked-oracle");
    const fixture = "#ABCDEFGHIJKLMNOP".slice(0, 16);
    const truth = topology.entries.map(entry => entry.cells.map(cell => fixture[cell]).join(""));
    const oracle = (words: readonly string[]) => {
      const inventory = new Set(words);
      const cells = topology.blocks.map(() => "");
      const recurse = (index: number): boolean => {
        if (index === across.length) {
          const all = topology.entries.map(entry => entry.cells.map(cell => cells[cell]).join(""));
          return down.every(entry => inventory.has(entry.cells.map(cell => cells[cell]).join("")))
            && new Set(all).size === all.length
            && !all.some((word, i) => all.slice(i + 1).some(other =>
              ["S", "ES", "D", "ED"].some(suffix => word + suffix === other || other + suffix === word)));
        }
        const entry = across[index];
        for (const word of words) {
          if (word.length !== entry.cells.length) continue;
          entry.cells.forEach((cell, offset) => { cells[cell] = word[offset]; });
          if (recurse(index + 1)) return true;
        }
        return false;
      };
      return recurse(0);
    };
    let positives = 0;
    let negatives = 0;
    for (let trial = 0; trial < 36; trial++) {
      const extras = Array.from({ length: 4 }, (_, index) =>
        Array.from({ length: index % 2 + 3 }, () => "ABCDE"[Math.floor(random() * 5)]).join(""));
      const words = shuffleCrosswordCandidates([...new Set([...truth.filter((_, i) => trial % 2 === 0 || i !== trial % truth.length), ...extras])], random);
      const expected = oracle(words);
      const budget = { remaining: 1_000_000 };
      const result = fillCrosswordTopology(topology, byLength(words), budget);
      expect(Boolean(result)).toBe(expected);
      expect(budget.remaining).toBeGreaterThan(0);
      if (expected) positives++; else negatives++;
    }
    expect(positives).toBeGreaterThan(0);
    expect(negatives).toBeGreaterThan(0);
  });
});
