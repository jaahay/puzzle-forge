import { describe, expect, it } from "vitest";
import { createRandom } from "../shared";
import { createCrosswordRowMaskSampler } from "./rowTopology";
import { fullSizeAnchorTopologies, generateSymmetricAnchorTopologies } from "./anchorTopologies";
import { buildCrosswordTopology, buildCrosswordTopologyFromMask, isCrosswordMaskValid, isCrosswordMaskValidAfterBlocking, type CrosswordAnswer } from "./model";
import { CrosswordVocabulary, areNearDuplicateCrosswordAnswers, fillCrosswordTopology, findCrosswordFill, generateCrosswordTopologies, generateCrosswordPortfolio, usesFullSizePortfolio, describeCrosswordTopology } from "./construction";

const record = (answer: string): CrosswordAnswer => ({
  answer,
  senses: [{ clues: ["Test clue"] }],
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
  it("generates bounded, deterministic symmetric long-entry challengers", () => {
    const lengths = new Set(Array.from({ length: 10 }, (_, index) => index + 3));
    const seed = "crossword:15x15:symmetric-portfolio-holdout-dec9:0";
    const sample = () => [...generateSymmetricAnchorTopologies(15, 15, lengths, seed)];
    const layouts = sample();
    expect(layouts).toHaveLength(2);
    expect(sample()).toEqual(layouts);
    for (const layout of layouts) {
      expect([layout.width, layout.height]).toEqual([15, 15]);
      expect(isCrosswordMaskValid(layout.blocks, 15, 15)).toBe(true);
      expect(layout.blocks).toEqual([...layout.blocks].reverse());
      const long = layout.entries.filter(entry => entry.cells.length >= 9);
      expect(long).toHaveLength(2);
      expect(long[0].direction).toBe(long[1].direction);
      expect(long[0].cells).toHaveLength(long[1].cells.length);
      expect(long[0].cells.map(cell => 224 - cell).reverse()).toEqual(long[1].cells);
      expect(layout.entries.every(entry => lengths.has(entry.cells.length))).toBe(true);
      expect(layout.entries.filter(entry => entry.cells.length < 9).every(entry => entry.cells.length <= 6)).toBe(true);
      expect(layout.blocks.slice(0, 15).some(block => !block)).toBe(true);
      expect(layout.blocks.some((block, cell) => !block && cell % 15 === 0)).toBe(true);
    }
    expect([...generateSymmetricAnchorTopologies(15, 15, new Set([3, 4, 5, 6]), seed)]).toEqual([]);
    expect([...generateSymmetricAnchorTopologies(15, 15, new Set([9, 10, 11, 12]), seed)]).toEqual([]);
  });

  it("constructs symmetric anchors in both rectangular orientations", () => {
    const lengths = new Set(Array.from({ length: 13 }, (_, index) => index + 3));
    for (const [width, height] of [[12, 15], [15, 12], [11, 13]]) {
      const seed = `crossword:${width}x${height}:rectangular-anchor-dec9:0`;
      const layouts = [...generateSymmetricAnchorTopologies(width, height, lengths, seed)];
      expect(layouts.length).toBeGreaterThan(0);
      expect(layouts.length).toBeLessThanOrEqual(2);
      for (const layout of layouts) {
        expect([layout.width, layout.height]).toEqual([width, height]);
        expect(isCrosswordMaskValid(layout.blocks, width, height)).toBe(true);
        expect(layout.blocks).toEqual([...layout.blocks].reverse());
        const long = layout.entries.filter(entry => entry.cells.length >= 9);
        expect(long).toHaveLength(2);
        expect(long[0].direction).toBe(long[1].direction);
        expect(long[0].cells.map(cell => width * height - 1 - cell).reverse()).toEqual(long[1].cells);
        if (width % 2 === 0) expect(long[0].direction).toBe("across");
        if (height % 2 === 0) expect(long[0].direction).toBe("down");
        expect(layout.entries.every(entry => lengths.has(entry.cells.length))).toBe(true);
        expect(layout.blocks.slice(0, width).some(block => !block)).toBe(true);
        expect(layout.blocks.some((block, cell) => !block && cell % width === 0)).toBe(true);
      }
    }
    expect([...generateSymmetricAnchorTopologies(12, 14, lengths, "even")]).toEqual([]);
  });

  it("offers distinct full-size anchor layouts with fully checked long entries", () => {
    expect(fullSizeAnchorTopologies.length).toBeGreaterThan(1);
    expect(new Set(fullSizeAnchorTopologies.map(layout => layout.blocks.join(","))).size)
      .toBe(fullSizeAnchorTopologies.length);
    for (const layout of fullSizeAnchorTopologies) {
      expect([layout.width, layout.height]).toEqual([15, 15]);
      expect(isCrosswordMaskValid(layout.blocks, 15, 15)).toBe(true);
      expect(layout.entries.some(entry => entry.cells.length >= 9)).toBe(true);
      for (const [cell, blocked] of layout.blocks.entries()) {
        expect(layout.entries.filter(entry => entry.cells.includes(cell))).toHaveLength(blocked ? 0 : 2);
      }
    }
  });

  it("fills a selected anchor geometry using the ordinary solver", () => {
    const layout = fullSizeAnchorTopologies[0];
    const solution = [
      "#NIT#FROND##ECO", "#EMU#LEVEE##COB", "#TON#ULEMA##HUE",
      "###DOMINOTHEORY", "#PARSEC##HIRES#", "LILAC####SPADE#",
      "ALL#ARGUS######", "NEE#REUSE###DAH", "#UGH#STAT##MEGA",
      "#PEEKAT##USEFUL", "###AILED#NOTYET", "#HORSERADISH###",
      "HOOTS##NUT#OWNS", "ESPY###TEE#DATE", "YES####ETD##SHE",
    ].join("");
    const words = layout.entries.map(entry => entry.cells.map(cell => solution[cell]).join(""));
    const result = fillCrosswordTopology(layout, byLength(words), { remaining: 1_000_000 });
    expect(result).not.toBeNull();
    expect(new Set(result!.answers.map(answer => answer.answer))).toEqual(new Set(words));
    expect(result!.solution).toHaveLength(225);
    expect([...result!.solution].map(letter => letter === "#")).toEqual(layout.blocks);
    layout.entries.forEach((entry, index) => {
      expect(entry.cells.map(cell => result!.solution[cell]).join("")).toBe(result!.answers[index].answer);
    });
  });

  it("validates only affected runs without weakening the global geometry invariant", () => {
    const fixtures = [
      { width: 5, height: 5, cuts: [0, 24], valid: true },
      { width: 5, height: 5, cuts: [2], valid: false },
      { width: 5, height: 5, cuts: [10], valid: false },
      { width: 7, height: 3, cuts: [3, 10, 17], valid: false },
      { width: 3, height: 3, cuts: [0, 1, 2, 3, 4, 5, 6, 7, 8], valid: false },
    ];
    for (const { width, height, cuts, valid } of fixtures) {
      const blocks = Array<boolean>(width * height).fill(false);
      expect(isCrosswordMaskValid(blocks, width, height)).toBe(true);
      for (const cell of cuts) blocks[cell] = true;
      expect(isCrosswordMaskValidAfterBlocking(blocks, width, height, cuts)).toBe(valid);
      expect(isCrosswordMaskValid(blocks, width, height)).toBe(valid);
      if (valid) {
        const topology = buildCrosswordTopologyFromMask(blocks, width, height);
        const rows = Array.from({ length: height }, (_, row) =>
          blocks.slice(row * width, (row + 1) * width).map(block => block ? "#" : ".").join(""));
        expect(topology).toEqual(buildCrosswordTopology(rows));
        blocks[0] = false;
        expect(topology.blocks[0]).toBe(true);
      }
    }
  });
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

  it("constructs bounded-run rectangular masks even without full-width answers", () => {
    const lengths = new Set([3, 4, 5, 6, 7, 8, 9]);
    const sample = (width: number, height: number) =>
      createCrosswordRowMaskSampler(width, height, lengths)!(createRandom("row-construction"))!;
    const blocks = sample(12, 15);
    expect(blocks).toEqual(sample(12, 15));
    expect(isCrosswordMaskValid(blocks, 12, 15)).toBe(true);
    const transpose = sample(15, 12);
    expect(transpose).toEqual(Array.from({ length: 180 }, (_, cell) =>
      blocks[(cell % 15) * 12 + Math.floor(cell / 15)]));
    for (const [width, height, mask] of [[12, 15, blocks], [15, 12, transpose]] as const) {
      const topology = buildCrosswordTopologyFromMask(mask, width, height);
      expect(topology.entries.every(entry => lengths.has(entry.cells.length))).toBe(true);
      expect(mask.slice(0, width).some(block => !block)).toBe(true);
      expect(mask.slice(-width).some(block => !block)).toBe(true);
      expect(mask.some((block, cell) => !block && cell % width === 0)).toBe(true);
      expect(mask.some((block, cell) => !block && cell % width === width - 1)).toBe(true);
    }
    expect(createCrosswordRowMaskSampler(12, 15, new Set([16]))).toBeNull();
  });

  it("includes whole-row proposals in the bounded geometry portfolio", () => {
    const lengths = new Set(Array.from({ length: 13 }, (_, index) => index + 3));
    const layouts = [...generateCrosswordTopologies(12, 15, lengths, createRandom("row-construction"), 1)];
    const bounded = layouts.find(topology => topology.blocks.some(Boolean));
    expect(bounded).toBeDefined();
    expect(bounded!.entries.every(entry => entry.cells.length <= 10)).toBe(true);
  });

  it("selects the full-size portfolio by area, including narrow rectangles", () => {
    expect(usesFullSizePortfolio(9, 11)).toBe(false);
    expect(usesFullSizePortfolio(10, 10)).toBe(true);
    expect(usesFullSizePortfolio(9, 15)).toBe(true);
    expect(usesFullSizePortfolio(15, 9)).toBe(true);
    expect(usesFullSizePortfolio(5, 15)).toBe(false);
  });

  it("interleaves distinct bounded and unrestricted full-size layouts", () => {
    const lengths = new Set(Array.from({ length: 13 }, (_, index) => index + 3));
    const seed = "crossword:15x15:full-size-dec7:0";
    const make = () => generateCrosswordPortfolio(15, 15, lengths, seed);
    const portfolio = make();
    const expected = [8, 7, 6].map(cap => {
      const random = createRandom(`${seed}:geometry:cap${cap}`);
      const sample = createCrosswordRowMaskSampler(15, 15,
        new Set([...lengths].filter(length => length <= cap)))!;
      for (let attempt = 0; attempt < 256; attempt++) {
        const mask = sample(random);
        if (mask && isCrosswordMaskValid(mask, 15, 15)) return buildCrosswordTopologyFromMask(mask, 15, 15);
      }
      throw new Error("Expected a bounded-row proposal");
    });
    expected.push(generateCrosswordTopologies(15, 15, lengths, createRandom(`${seed}:geometry`)).next().value!);
    const layouts = expected.map(() => portfolio.next().value);
    expect(layouts).toEqual(expected);
    expect(layouts).toEqual(expected.map((_, index) => {
      const iterator = make();
      for (let step = 0; step < index; step++) iterator.next();
      return iterator.next().value;
    }));
    const finite = [...generateCrosswordPortfolio(12, 15, lengths, seed, 8)];
    expect(finite.length).toBeLessThanOrEqual(33);
    expect(new Set(finite.map(layout => layout.blocks.join(","))).size).toBe(finite.length);
    expect(finite.every(layout => isCrosswordMaskValid(layout.blocks, 12, 15))).toBe(true);
    expect([...generateCrosswordPortfolio(15, 15, lengths, seed, 0)]).toEqual([]);
    expect([...generateCrosswordPortfolio(15, 15, new Set([16]), seed, 8)]).toEqual([]);
  });

  it.each([
    [15, 7, true], [7, 15, true], [8, 13, true], [13, 8, true],
    [8, 14, true], [14, 8, true], [8, 15, true], [15, 8, true],
    [9, 15, false], [15, 9, false],
  ] as const)("interleaves bounded and unrestricted proposals at %i × %i (relaxed: %s)", (width, height, relaxed) => {
    const lengths = new Set(Array.from({ length: 13 }, (_, index) => index + 3));
    const seed = `crossword:${width}x${height}:coverage-v1`;
    const expected = [8, 7, 6].map(cap => {
      const random = createRandom(`${seed}:geometry:cap${cap}`);
      const sample = createCrosswordRowMaskSampler(width, height,
        new Set([...lengths].filter(length => length <= cap)), relaxed)!;
      for (let attempt = 0; attempt < 256; attempt++) {
        const mask = sample(random);
        if (mask && isCrosswordMaskValid(mask, width, height)) return buildCrosswordTopologyFromMask(mask, width, height);
      }
      throw new Error("Expected a bounded-row proposal");
    });
    expected.push(generateCrosswordTopologies(width, height, lengths, createRandom(`${seed}:geometry`)).next().value!);
    const sample = () => {
      const portfolio = generateCrosswordPortfolio(width, height, lengths, seed);
      return expected.map(() => portfolio.next().value);
    };
    const layouts = sample();
    expect(layouts).toEqual(expected);
    expect(sample()).toEqual(layouts);
    expect(new Set(expected.map(layout => layout.blocks.join(","))).size).toBe(4);
    expect(expected.every(layout => isCrosswordMaskValid(layout.blocks, width, height))).toBe(true);
    expect(expected.slice(0, 3).every((layout, index) =>
      layout.entries.every(entry => entry.cells.length <= [8, 7, 6][index]))).toBe(true);
    expect(expected[3].entries.some(entry => entry.cells.length > 8)).toBe(true);
  });

  it.each([[7, 14], [14, 7]] as const)("preserves the ordinary portfolio at %i × %i", (width, height) => {
    const lengths = new Set(Array.from({ length: 13 }, (_, index) => index + 3));
    const seed = `crossword:${width}x${height}:coverage-v1`;
    expect([...generateCrosswordPortfolio(width, height, lengths, seed, 8)]).toEqual(
      [...generateCrosswordTopologies(width, height, lengths, createRandom(`${seed}:geometry`), 8)]);
  });

  it("does not return geometries with unsupported entry lengths", () => {
    expect([...generateCrosswordTopologies(6, 7, new Set([20]), createRandom("unsupported"), 8)]).toEqual([]);
  });
});

describe("Crossword search correctness", () => {
  it("keeps conflict history local to each fill attempt", () => {
    const topology = buildCrosswordTopology(["...", "...", "..."]);
    const bank = byLength(["AAA", "ABA", "ABD", "ACA", "ADA", "BBC", "BDC",
      "CAB", "CAD", "CCB", "CCC", "DAA", "DAC", "DBB"]);
    const vocabulary = new CrosswordVocabulary(bank);
    const solve = () => findCrosswordFill([topology], vocabulary, { remaining: 100_000 }, 100_000);
    const first = solve();
    expect(first).not.toBeNull();
    const answers = first!.answers.map(answer => answer.answer);
    expect(new Set(answers).size).toBe(topology.entries.length);
    topology.entries.forEach((entry, index) => {
      expect(entry.cells.map(cell => first!.solution[cell]).join("")).toBe(answers[index]);
      expect(bank.get(3)!.some(answer => answer.answer === answers[index])).toBe(true);
    });
    expect(findCrosswordFill([topology], vocabulary, { remaining: 100 }, 100)).toBeNull();
    expect(solve()).toEqual(first);
  });

  it("rejects incompatible crossings even when each length has enough distinct answers", () => {
    const topology = buildCrosswordTopology(["...", "...", "..."]);
    const bank = byLength(["AAA", "BBB", "CCC", "DDD", "EEE", "FFF"]);
    expect(fillCrosswordTopology(topology, bank, { remaining: 10_000 })).toBeNull();
  });

  it("recognizes explicit irregular variants without broad spelling substitutions", () => {
    for (const [a, b] of [["THESIS", "THESES"], ["ANALYSIS", "ANALYSES"],
      ["LEAF", "LEAVES"], ["WIFE", "WIVES"], ["AXIS", "AXES"]]) {
      expect(areNearDuplicateCrosswordAnswers(a, b)).toBe(true);
      expect(areNearDuplicateCrosswordAnswers(b, a)).toBe(true);
    }
    for (const [a, b] of [["PARIS", "PARES"], ["MOTIF", "MOTIVES"],
      ["ROOMY", "ROOMIES"], ["THESIS", "THEMES"]]) {
      expect(areNearDuplicateCrosswordAnswers(a, b)).toBe(false);
      expect(areNearDuplicateCrosswordAnswers(b, a)).toBe(false);
    }
  });

  it("rejects forced irregular variants even at the same entry length", () => {
    const topology = buildCrosswordTopology(["......", "......", "......"]);
    // The three six-letter entries must consume every available six-letter
    // spelling. This is a structurally fillable grid without variant exclusion.
    const conflicting = byLength(["THESIS", "THESES", "ABCDEF", "TTA", "HHB", "EEC", "SSD", "IEE", "SSF"]);
    const budget = { remaining: 100_000 };
    expect(fillCrosswordTopology(topology, conflicting, budget)).toBeNull();
    expect(budget.remaining).toBeGreaterThan(0);
    const control = byLength(["THESIS", "THEMES", "ABCDEF", "TTA", "HHB", "EEC", "SMD", "IEE", "SSF"]);
    expect(fillCrosswordTopology(topology, control, { remaining: 100_000 })?.solution)
      .toBe("THESISTHEMESABCDEF");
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
    const bank = byLength(["ABC", "DEF", "GHI", "ADG", "BEH", "CFI",
      "ABCD", "EFGH", "IJKL", "MNOP", "AEIM", "BFJN", "CGKO", "DHLP"]);
    const cost = (topology: typeof easy) => {
      const full = { remaining: 100_000 };
      expect(fillCrosswordTopology(topology, bank, full)).not.toBeNull();
      return 100_000 - full.remaining + 1;
    };
    const allowance = cost(easy);
    // These are fixed domains, with a deliberately insufficient allowance
    // for the larger problem, not an elapsed-time or performance assertion.
    expect(fillCrosswordTopology(hard, bank, { remaining: allowance - 1 })).toBeNull();
    const outcomes: string[] = [];
    const result = findCrosswordFill([hard, easy], bank, { remaining: allowance * 2 },
      allowance, attempt => outcomes.push(attempt.outcome));
    expect(outcomes).toEqual(["budget-exhausted", "filled"]);
    expect(result?.topology).toEqual(easy);
  });

  it("deepens an exhausted layout only after the fresh portfolio is exhausted", () => {
    const topology = buildCrosswordTopology(["...", "...", "..."]);
    const bank = byLength(["ABC", "DEF", "GHI", "ADG", "BEH", "CFI"]);
    const full = { remaining: 100_000 };
    expect(fillCrosswordTopology(topology, bank, full)).not.toBeNull();
    const required = 100_000 - full.remaining + 1; // portfolio attempt charge
    const initial = Math.ceil(required / 2);
    const outcomes: string[] = [];
    const budget = { remaining: initial + required + 1 };
    const result = findCrosswordFill([topology], bank, budget, initial, attempt => outcomes.push(attempt.outcome));
    expect(outcomes).toEqual(["budget-exhausted", "filled"]);
    expect(result?.solution).toBeDefined();
    // No restart when the remaining allowance cannot improve on the first.
    const small = { remaining: initial * 2 - 1 };
    const retries: string[] = [];
    expect(findCrosswordFill([topology], bank, small, initial, attempt => retries.push(attempt.outcome))).toBeNull();
    expect(retries).toEqual(["budget-exhausted"]);
    expect(small.remaining).toBe(initial - 1);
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


});
