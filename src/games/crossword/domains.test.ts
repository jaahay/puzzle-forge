import { describe, expect, it } from "vitest";
import type { CrosswordAnswer } from "./model";
import { createCrosswordDomain, restrictCrosswordDomain, excludeCrosswordDomainAnswers,
  chooseCrosswordDomainAnswer, firstCrosswordDomainAnswer, crosswordDomainRanks } from "./domains";

const record = (answer: string): CrosswordAnswer => ({ answer, senses: [] });
const mask = (letters: string) => [...letters].reduce((bits, letter) =>
  bits | (1 << (letter.charCodeAt(0) - 65)), 0);
const unlimited = () => true;
const words = (domain: ReturnType<typeof createCrosswordDomain>) =>
  [...crosswordDomainRanks(domain)].map(rank => domain.index.records[rank].answer);

describe("Crossword candidate domains", () => {
  it("intersects positional postings without losing correlations or seeded order", () => {
    // More than eight survivors exercise posting-based support; the later
    // restriction crosses into direct small-domain support calculation.
    const records = ["ABD", "ACD", "ABE", "ACE", "ABF", "ACF", "ABG", "ACG", "ABH", "ACH",
      "BAD", "DBZ"].map(record);
    const original = createCrosswordDomain(records);
    // A broad allowed mask can be implemented by subtracting just D.
    expect(words(restrictCrosswordDomain(original, 0, mask("AB"), unlimited)!))
      .toEqual(records.slice(0, 11).map(item => item.answer));
    const first = restrictCrosswordDomain(original, 0, mask("A"), unlimited)!;
    expect(first.size).toBe(10);
    expect(first.masks).toEqual([mask("A"), mask("BC"), mask("DEFGH")]);
    expect(words(first)).toEqual(records.slice(0, 10).map(item => item.answer));
    const second = restrictCrosswordDomain(first, 1, mask("C"), unlimited)!;
    expect(words(second)).toEqual(["ACD", "ACE", "ACF", "ACG", "ACH"]);
    expect(second.masks).toEqual([mask("A"), mask("C"), mask("DEFGH")]);
    expect(restrictCrosswordDomain(second, 0, mask("A"), unlimited)).toBe(second);
    // C in position two and Z in position three cannot be combined.
    expect(restrictCrosswordDomain(second, 2, mask("Z"), unlimited)).toBeNull();
    expect(words(original)).toEqual(records.map(item => item.answer));
    expect(restrictCrosswordDomain(original, 0, mask("A"), () => false)).toBeNull();
  });

  it("preserves exact supports after indexed restriction and targeted exclusions", () => {
    const records = ["ABCA", "ABCB", "ABCC", "ABDA", "ABDB", "ABDC",
      "ACCA", "ACCB", "ACCC", "ACDA", "ACDB", "ACDC", "ADZZ", "AEXX"].map(record);
    const original = createCrosswordDomain(records);
    const restricted = restrictCrosswordDomain(original, 1, mask("BCD"), unlimited)!;
    expect(restricted.size).toBe(13);
    expect(restricted.masks).toEqual([mask("A"), mask("BCD"), mask("CDZ"), mask("ABCZ")]);
    const reduced = excludeCrosswordDomainAnswers(restricted, ["ADZZ", "AEXX", "ABCA"], unlimited)!;
    expect(reduced.size).toBe(11);
    expect(words(reduced)).toEqual(records.slice(1, 12).map(item => item.answer));
    expect(reduced.masks).toEqual([mask("A"), mask("BC"), mask("CD"), mask("ABC")]);
    expect(original.masks).toEqual([mask("A"), mask("BCDE"), mask("CDXZ"), mask("ABCXZ")]);
  });

  it("traverses the same immutable index in an independent candidate order", () => {
    const records = Array.from({ length: 36 }, (_, i) =>
      record("A" + String.fromCharCode(65 + Math.floor(i / 6)) + String.fromCharCode(65 + i % 6)));
    const original = createCrosswordDomain(records);
    const permutation = Array.from({ length: records.length }, (_, i) => (i * 5 + 7) % records.length);
    const priorities = Array<number>(records.length);
    permutation.forEach((rank, priority) => { priorities[rank] = priority; });
    const order = { ranks: permutation, priorities };
    const dense = excludeCrosswordDomainAnswers(original, [records[0].answer, records[32].answer], unlimited)!;
    expect([...crosswordDomainRanks(dense, order)]).toEqual(permutation.filter(rank => rank !== 0 && rank !== 32));
    const sparse = restrictCrosswordDomain(dense, 1, mask("F"), unlimited)!;
    expect([...crosswordDomainRanks(sparse, order)]).toEqual(permutation.filter(rank => rank >= 30 && rank !== 32));
    expect([...crosswordDomainRanks(sparse)]).toEqual([30, 31, 33, 34, 35]);
    expect([...crosswordDomainRanks(original)]).toEqual(records.map((_, rank) => rank));
  });

  it("enumerates every nibble pattern in ascending rank order, including gaps", () => {
    const records = Array.from({ length: 80 }, (_, rank) =>
      record("A" + String.fromCharCode(65 + Math.floor(rank / 26), 65 + rank % 26)));
    const original = createCrosswordDomain(records);
    // Preserve the indexed representation while covering zero, singleton,
    // mixed, and full nibbles across machine-word boundaries.
    const keep = records.map((_, rank) => rank).filter(rank =>
      (Math.floor(rank / 4) % 16 & (1 << (rank % 4))) !== 0);
    const excluded = records.filter((_, rank) => !keep.includes(rank)).map(item => item.answer);
    const indexed = excludeCrosswordDomainAnswers(original, excluded, unlimited)!;
    expect("bits" in indexed).toBe(true);
    expect([...crosswordDomainRanks(indexed)]).toEqual(keep);

    // The same enumeration also materializes the surviving sparse ranks.
    // Leave gaps of several zero nibbles and a partial leading nibble.
    const tail = [4, 30, 35, 63, 68, 77];
    const sparse = excludeCrosswordDomainAnswers(indexed,
      keep.filter(rank => !tail.includes(rank)).map(rank => records[rank].answer), unlimited)!;
    expect("ranks" in sparse).toBe(true);
    expect([...crosswordDomainRanks(sparse)]).toEqual(tail);
  });

  it("uses direct survivor support for narrowed domains backed by wide postings", () => {
    const records = Array.from({ length: 2048 }, (_, rank) => record(
      String.fromCharCode(65 + Math.floor(rank / 676), 65 + Math.floor(rank / 26) % 26, 65 + rank % 26)));
    const original = createCrosswordDomain(records);
    const first = restrictCrosswordDomain(original, 0, mask("A"), unlimited)!;
    const narrowed = restrictCrosswordDomain(first, 1, mask("Z"), unlimited)!;
    // A 26-word subset of a 2048-word index uses the direct representation.
    expect("ranks" in narrowed).toBe(true);
    expect(narrowed.size).toBe(26);
    expect(narrowed.masks).toEqual([mask("A"), mask("Z"), mask("ABCDEFGHIJKLMNOPQRSTUVWXYZ")]);
    const reverse = records.map((_, rank) => records.length - 1 - rank);
    const order = { ranks: reverse, priorities: reverse };
    expect([...crosswordDomainRanks(narrowed, order)]).toEqual(reverse.filter(rank => rank >= 650 && rank < 676));
    const reduced = excludeCrosswordDomainAnswers(narrowed, ["AZA", "AZZ", "AAA"], unlimited)!;
    expect(words(reduced)).toEqual(records.slice(651, 675).map(item => item.answer));
    expect(reduced.masks).toEqual([mask("A"), mask("Z"), mask("BCDEFGHIJKLMNOPQRSTUVWXY")]);
    expect(words(restrictCrosswordDomain(reduced, 2, mask("BY"), unlimited)!)).toEqual(["AZB", "AZY"]);
    expect(original.size).toBe(2048);
    expect(first.size).toBe(676);
    expect(narrowed.size).toBe(26);
  });

  it("excludes exact spellings and chooses ranks across a machine-word boundary", () => {
    const records = Array.from({ length: 36 }, (_, i) =>
      record("A" + String.fromCharCode(65 + Math.floor(i / 6)) + String.fromCharCode(65 + i % 6)));
    const original = createCrosswordDomain(records);
    const reduced = excludeCrosswordDomainAnswers(original,
      [records[0].answer, records[32].answer, "ZZZ"], unlimited)!;
    expect([...crosswordDomainRanks(reduced)]).toEqual(Array.from({ length: 36 }, (_, i) => i)
      .filter(rank => rank !== 0 && rank !== 32));
    expect(reduced.size).toBe(34);
    // The posting spans rank 31 (the sign bit of its machine word)
    // and the partial final word. Restriction must preserve both.
    const tail = restrictCrosswordDomain(reduced, 1, mask("F"), unlimited)!;
    expect([...crosswordDomainRanks(tail)]).toEqual([30, 31, 33, 34, 35]);
    expect(tail.masks).toEqual([mask("A"), mask("F"), mask("ABDEF")]);
    const narrowed = excludeCrosswordDomainAnswers(tail, [records[31].answer], unlimited)!;
    expect([...crosswordDomainRanks(narrowed)]).toEqual([30, 33, 34, 35]);
    expect(narrowed.masks).toEqual([mask("A"), mask("F"), mask("ADEF")]);
    expect(chooseCrosswordDomainAnswer(narrowed, 31, unlimited)).toBeNull();
    expect(firstCrosswordDomainAnswer(narrowed)).toBe(records[30]);
    expect(words(restrictCrosswordDomain(narrowed, 2, mask("EF"), unlimited)!))
      .toEqual([records[34].answer, records[35].answer]);
    expect([...crosswordDomainRanks(tail)]).toEqual([30, 31, 33, 34, 35]);
    expect(chooseCrosswordDomainAnswer(reduced, 32, unlimited)).toBeNull();
    const selected = chooseCrosswordDomainAnswer(reduced, 35, unlimited)!;
    expect(selected.size).toBe(1);
    expect(firstCrosswordDomainAnswer(selected)).toBe(records[35]);
    expect(selected.masks).toEqual([...records[35].answer].map(mask));
    expect(excludeCrosswordDomainAnswers(selected, [records[35].answer], unlimited)).toBeNull();
    expect(original.size).toBe(36);
  });
});
