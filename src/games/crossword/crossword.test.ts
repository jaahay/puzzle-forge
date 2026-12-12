import { readCrosswordTestBank } from "./testBank";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCrosswordTopology } from "./model";
import { parseCrosswordClueBank, selectCrosswordClues } from "./clues";
import { prepareCrosswordBank } from "./bank";
import { createRandom } from "../shared";
import { createCrosswordSearchOrder, describeCrosswordTopology, findCrosswordFill, generateCrosswordPortfolio } from "./construction";
import { areNearDuplicateCrosswordAnswers, generateCrossword } from "./generate";

const bank = parseCrosswordClueBank(readCrosswordTestBank());

describe("Crossword topology", () => {
  it("numbers starts in reading order, sharing a number across directions", () => {
    const board = buildCrosswordTopology(["##...", "#....", ".....", "....#", "...##"]);
    expect(board.numbers).toEqual([null, null, 1, 2, 3, null, 4, null, null, null, 5, null, null, null, null, 6, null, null, null, null, 7, null, null, null, null]);
    expect(board.entries.filter(entry => entry.direction === "across").map(entry => entry.cells.length)).toEqual([3, 4, 5, 4, 3]);
    expect(board.entries.filter(entry => entry.direction === "down").map(entry => entry.cells.length)).toEqual([5, 4, 3, 4, 3]);
    expect(board.entries.filter(entry => entry.number === 1).map(entry => entry.direction)).toEqual(["across", "down"]);
    for (let i = 0; i < board.blocks.length; i++) {
      expect(board.entries.filter(entry => entry.cells.includes(i)).length).toBe(board.blocks[i] ? 0 : 2);
    }
  });
  it("rejects ragged, invalid, short, empty and disconnected layouts", () => {
    for (const rows of [[], ["...", ".."], ["...","..X","..."], ["..",".."], ["###","###","###"], ["...#...", "...#...", "...#..."]]) {
      expect(() => buildCrosswordTopology(rows)).toThrow();
    }
  });
});

describe("Crossword clue inventory", () => {
  it("contains deliberately selected, distinct clue/answer pairs", () => {
    expect(bank.length).toBeGreaterThanOrEqual(500);
    expect(bank.filter(record => record.senses.length > 1).length).toBeGreaterThan(25);
    expect(bank.filter(record => record.senses.some(sense => sense.clues.length > 1)).length).toBeGreaterThan(20);
    for (const n of [3, 4, 5]) expect(bank.filter(record => record.answer.length === n).length).toBeGreaterThan(15);
    // Crossword may deliberately admit expressions and names absent from the
    // broad spelling reference. Those must have an explicit editorial source form.
    const editorial = new URL("../../../assets/lexicon/crossword/", import.meta.url);
    const authored = readdirSync(editorial)
      .filter(name => name === "authored.json" || /^authored-.*\.json$/.test(name))
      .flatMap(name => JSON.parse(readFileSync(new URL(name, editorial), "utf8")) as { answer: string; senses: { expression?: string }[] }[]);
    const explicitForms = new Map(authored.filter(record => record.senses.some(sense => sense.expression))
      .map(record => [record.answer, record.senses.flatMap(sense => sense.expression ? [sense.expression] : [])]));
    for (const name of readdirSync(editorial).filter(name => /^wordnet-clues(?:-.*)?\.tsv$/.test(name))) {
      for (const line of readFileSync(new URL(name, editorial), "utf8").trimEnd().split("\n")) {
        const [answer, , , , , expression] = line.split("|");
        if (expression) explicitForms.set(answer, [...(explicitForms.get(answer) ?? []), expression]);
      }
    }
    for (const n of [4, 5]) {
      const spelling = JSON.parse(readFileSync(new URL(`../../../public/lexicon/word-guess/banks/${n}.json`, import.meta.url), "utf8")) as { validGuesses: string[] };
      const accepted = new Set(spelling.validGuesses);
      for (const record of bank.filter(record => record.answer.length === n)) {
        if (!accepted.has(record.answer)) {
          const expressions = explicitForms.get(record.answer);
          expect(expressions?.length).toBeGreaterThan(0);
          for (const expression of expressions ?? []) {
            expect(expression.replace(/[ '\u2019-]/g, "").toUpperCase()).toBe(record.answer);
          }
        }
      }
    }
  });
  it("admits familiar names, informal language and normalized phrases deliberately", () => {
    const answers = new Set(bank.map(record => record.answer));
    for (const answer of ["ADELE", "LEGO", "YODA", "NOPE", "YEET", "NOCAP", "MYBAD", "OHNO"]) {
      expect(answers.has(answer)).toBe(true);
    }
  });
  it("rejects malformed records and duplicate answers, senses or clue formulations", () => {
    const sense = { clues: ["Pet that purrs"] };
    const valid = { answer: "CAT", senses: [sense] };
    for (const invalid of [
      null, [], [{ ...valid, answer: "cat" }], [{ ...valid, answer: "AB" }],
      [{ ...valid, senses: [] }], [valid, valid],
      [{ ...valid, senses: [sense, sense] }],
      [{ ...valid, senses: [sense, { clues: ["Other clue", "Pet that purrs"] }] }],
      [{ ...valid, senses: [{ clues: [] }] }],
      [{ ...valid, senses: [{ ...sense, clues: [""] }] }],
      [{ ...valid, senses: [{ ...sense, clues: ["Pet", "Pet"] }] }],
    ]) expect(() => parseCrosswordClueBank(invalid)).toThrow();
  });
});

describe("Compact Crossword construction", () => {
  it("rejects simple repeated spelling variants in either order, without banning unrelated shared prefixes", () => {
    for (const [a, b] of [["OWE", "OWES"], ["AGE", "AGED"], ["PASS", "PASSES"], ["CARE", "CARED"]]) {
      expect(areNearDuplicateCrosswordAnswers(a, b)).toBe(true);
      expect(areNearDuplicateCrosswordAnswers(b, a)).toBe(true);
    }
    for (const [a, b] of [["EAR", "EARTH"], ["CAT", "CAR"], ["AREA", "ARE"], ["BOW", "BOWL"]]) {
      expect(areNearDuplicateCrosswordAnswers(a, b)).toBe(false);
    }
  });
  it("constructs deterministic, fully checked boards with distinct approved answers across seeds", () => {
    const byAnswer = new Map(bank.map(record => [record.answer, record.senses.flatMap(sense => sense.clues)]));
    const layouts = new Set<string>();
    const selectedClues = new Map<string, Set<string>>();
    const solutions = new Set<string>();
    const answerSets = new Set<string>();
    for (let i = 0; i < 128; i++) {
      const board = generateCrossword(`sweep-${i}`, 5, 5, bank);
      expect(board.width).toBe(5);
      expect(board.height).toBe(5);
      expect(board.solution).toMatch(/^[A-Z#]{25}$/);
      expect(board.entries).toHaveLength(10);
      const found: string[] = [];
      for (const entry of board.entries) {
        const answer = entry.cells.map(cell => board.solution[cell]).join("");
        expect(byAnswer.get(answer)).toContain(entry.clue);
        found.push(answer);
        const observed = selectedClues.get(answer) ?? new Set<string>();
        observed.add(entry.clue);
        selectedClues.set(answer, observed);
      }
      expect(new Set(found).size).toBe(10);
      expect(found.some((answer, i) => found.slice(i + 1).some(other => areNearDuplicateCrosswordAnswers(answer, other)))).toBe(false);
      for (let cell = 0; cell < board.solution.length; cell++) {
        expect(board.solution[cell] === "#").toBe(board.blocks[cell]);
        const directions = board.entries.filter(entry => entry.cells.includes(cell)).map(entry => entry.direction).sort();
        expect(directions).toEqual(board.blocks[cell] ? [] : ["across", "down"]);
      }
      const reordered = [...bank].reverse().map(record => ({
        ...record, senses: [...record.senses].reverse().map(sense => ({
          ...sense, clues: [...sense.clues].reverse(),
        })),
      }));
      expect(generateCrossword(`sweep-${i}`, 5, 5, reordered)).toEqual(board);
      layouts.add(board.blocks.map(block => block ? "#" : ".").join(""));
      solutions.add(board.solution);
      answerSets.add(found.sort().join(","));
    }
    expect(layouts.size).toBe(7);
    expect(solutions.size).toBeGreaterThanOrEqual(16);
    expect(answerSets.size).toBeGreaterThanOrEqual(40);
    // Alternative clue formulations must be exercised in generated boards,
    // not merely present in the source bank.
    expect([...selectedClues.values()].some(clues => clues.size > 1)).toBe(true);
    expect(bank.some(record => record.senses.filter(sense =>
      sense.clues.some(clue => selectedClues.get(record.answer)?.has(clue))).length > 1)).toBe(true);
  }, 30_000);

  it("reuses a prepared vocabulary without retaining search state or changing seeded output", () => {
    const prepared = prepareCrosswordBank(bank);
    const index = prepared.domain(3);
    const first = generateCrossword("reused-bank", 5, 5, prepared);
    generateCrossword("other-seed", 5, 5, prepared);
    expect(prepared.domain(3)).toBe(index);
    expect(generateCrossword("reused-bank", 5, 5, prepared)).toEqual(first);
    expect(generateCrossword("reused-bank", 5, 5, bank)).toEqual(first);
  });

  it("does not weight fill by the number of clues or senses", () => {
    const expanded = bank.map(record => ({
      ...record, senses: [
        ...record.senses.map((sense, index) => ({ ...sense, clues: [...sense.clues, "Synthetic alternate formulation " + index] })),
        { clues: ["Synthetic test clue"] },
      ],
    }));
    for (let i = 0; i < 12; i++) {
      expect(generateCrossword(`variant-${i}`, 5, 5, expanded).solution).toBe(generateCrossword(`variant-${i}`, 5, 5, bank).solution);
    }
  });

  it("keeps the progress baseline stable across clue edits", () => {
    const board = generateCrossword("baseline", 5, 5, bank);
    const answer = board.entries[0].cells.map(cell => board.solution[cell]).join("");
    const revised = generateCrossword("baseline", 5, 5, bank.map(record => record.answer === answer ? {
      ...record, senses: record.senses.map(sense => ({ ...sense, clues: sense.clues.map(clue => clue + " (revised)") })),
    } : record));
    expect(revised.solution).toBe(board.solution);
    expect(revised.entries[0].clue).not.toBe(board.entries[0].clue);
    expect(board.checksum).toBe(JSON.stringify(["crossword", board.width, board.height, board.solution]));
    expect(revised.checksum).toBe(board.checksum);
  });

  it("fails explicitly with insufficient fill", () => {
    expect(() => generateCrossword("impossible", 5, 5, [{ answer: "CAT", senses: [{ clues: ["Pet"] }] }])).toThrow("Could not construct");
  });
});

describe("Medium Crossword composition", () => {
  const recordsFor = (boards: readonly (readonly string[])[]) => {
    const answers = new Set<string>();
    for (const rows of boards) {
      const solution = rows.join("");
      const topology = buildCrosswordTopology(rows.map(row => row.replace(/[A-Z]/g, ".")));
      for (const entry of topology.entries) {
        answers.add(entry.cells.map(cell => solution[cell]).join(""));
      }
    }
    return [...answers].map(answer => ({ answer, senses: [{ clues: ["Fixture clue for " + answer] }] }));
  };

  it("prefers a richer valid challenger while retaining a viable primary fill", () => {
    const primary = [
      "BAD#IDO", "RBI#NEW", "ROSETTE", "#LAYER#", "LIBERAL", "ESL#ICU", "THE#MTV",
    ];
    const richer = [
      "###ARTY", "###LARA", "##DATUM", "WORRIES", "ALAMO##", "RAKE###", "DYED###",
    ];
    const fallback = generateCrossword("review-b", 7, 7, recordsFor([primary]));
    expect(fallback.solution).toBe(primary.join(""));
    const bank = recordsFor([primary, richer]);
    const improved = generateCrossword("review-b", 7, 7, bank);
    expect(improved.solution).toBe(richer.join(""));
    expect(generateCrossword("review-b", 7, 7, [...bank].reverse())).toEqual(improved);
    expect(improved.checksum).toBe(JSON.stringify(["crossword", 7, 7, richer.join("")]));
    expect(improved.checksum).not.toBe(fallback.checksum);
  });

  it("retains the primary fill when a lower short-entry proportion disguises shorter answers", () => {
    const primary = [
      "AMP##ANY", "PAR##NEE", "PREVENTS", "##CIAO##", "IHEARYOU", "ROD##ERR", "EWE##DEN",
    ];
    const weaker = [
      "PEP##IPA", "HALF#NBA", "DRAB#ASH", "##NIGH##", "URN#READ", "ROE#RATE", "LCD##PEW",
    ];
    // Both have 44 playable cells and 18 three-letter entries; the
    // challenger has more entries overall and thus a lower proportion,
    // but its mean length falls from 88/23 to 88/25.
    const seed = "pr462-review-fresh:1";
    const combined = recordsFor([primary, weaker]);
    const vocabulary = prepareCrosswordBank(combined);
    const lengths = new Set(vocabulary.byLength.keys());
    const stream = "crossword:8x7:" + seed;
    const search = (key: string, budget: { remaining: number }) => findCrosswordFill(
      generateCrosswordPortfolio(8, 7, lengths, key), vocabulary, budget, 3_000_000, undefined,
      createCrosswordSearchOrder(vocabulary, length => createRandom(key + ":answers:" + length)),
    );
    // Establish both candidates with the same vocabulary and production
    // streams: adding records can change the primary answer permutation.
    const budget = { remaining: 42_000_000 };
    const first = search(stream, budget);
    const challenger = search(stream + ":recovery", { remaining: Math.min(budget.remaining, 6_000_000) });
    if (!first || !challenger) throw new Error("Expected two viable composition fixtures");
    expect(first.solution).toBe(primary.join(""));
    expect(challenger.solution).toBe(weaker.join(""));
    const before = describeCrosswordTopology(first.topology);
    const after = describeCrosswordTopology(challenger.topology);
    expect(before.entryLengths[3]).toBe(18);
    expect(after.entryLengths[3]).toBe(18);
    expect(after.shortFraction).toBeLessThan(before.shortFraction);
    expect(after.meanLength).toBeLessThan(before.meanLength);

    const result = generateCrossword(seed, 8, 7, combined);
    expect(result.solution).toBe(first.solution);
    expect(result.checksum).toBe(JSON.stringify(["crossword", 8, 7, first.solution]));
    expect(generateCrossword("pr462-review-fresh:1", 8, 7, [...combined].reverse())).toEqual(result);
  });
});

describe("Whole-puzzle Crossword clue selection", () => {
  it("uses a same-sense alternative to avoid the repeated wording in review-a", () => {
    const records = [
      { answer: "OKAYS", senses: [{ clues: ["Gives the go-ahead to"] }] },
      { answer: "LET", senses: [
        { clues: ["Give permission to", "Give the go-ahead to"] },
        { clues: ["Make a property available to a tenant"] },
      ] },
    ];
    const seed = "crossword:15x15:review-a";
    expect(selectCrosswordClues([records[1]], seed)).toEqual(["Give the go-ahead to"]);
    expect(selectCrosswordClues(records, seed)).toEqual(["Gives the go-ahead to", "Give permission to"]);
    expect(selectCrosswordClues(records, seed)).toEqual(selectCrosswordClues(records, seed));
    expect(selectCrosswordClues([...records].reverse(), seed)).toEqual(["Give permission to", "Gives the go-ahead to"]);
  });

  it("retains a selected sense when another formulation would introduce a new repetition", () => {
    const records = [
      { answer: "ALPHA", senses: [{ clues: ["A shared phrase here!"] }] },
      { answer: "BRAVO", senses: [
        { clues: ["A shared phrase here", "Another clue already used"] },
        { clues: ["Totally different meaning"] },
      ] },
      { answer: "CHARLIE", senses: [{ clues: ["a shared phrase here."] }] },
      { answer: "DELTA", senses: [{ clues: ["Another clue already used"] }] },
    ];
    const seed = "clue-fixture:1";
    const original = records.map(record => selectCrosswordClues([record], seed)[0]);
    expect(original[1]).toBe("A shared phrase here");
    expect(selectCrosswordClues(records, seed)).toEqual(original);
    // Removing the competing alternative's conflict permits the repair.
    expect(selectCrosswordClues(records.slice(0, 3), seed)[1]).toBe("Another clue already used");
  });

  it("does not rewrite independent clues merely for sharing vocabulary or a short inflection", () => {
    const records = [
      { answer: "ALPHA", senses: [{ clues: ["Give permission"] }] },
      { answer: "BRAVO", senses: [{ clues: ["Gives permission", "Something different"] }] },
      { answer: "DELTA", senses: [{ clues: ["Permission to leave a meeting"] }] },
    ];
    const seed = "clue-fixture:1";
    const original = records.map(record => selectCrosswordClues([record], seed)[0]);
    expect(original[1]).toBe("Gives permission");
    expect(selectCrosswordClues(records, seed)).toEqual(original);
  });
});
