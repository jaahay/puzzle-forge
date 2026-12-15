import type { CrosswordAnswer } from "./model";

// Candidate rank is its position in the unique spelling inventory.
// Positional postings are independent of the order in which search tries
// candidates. One immutable index per length is reusable across puzzles.
type DomainIndex = {
  records: readonly CrosswordAnswer[];
  positions: readonly (readonly bigint[])[];
  byAnswer: ReadonlyMap<string, number>;
  units: number;
};

type DomainBase = {
  index: DomainIndex;
  size: number;
  masks: readonly number[];
};

type IndexedDomain = DomainBase & { bits: bigint };
type SparseDomain = DomainBase & { ranks: readonly number[] };
export type CrosswordDomain = IndexedDomain | SparseDomain;

// A small subset no longer benefits from vocabulary-wide set operations.
// Scale the crossover with the width of the original postings: inspecting
// one surviving rank can be cheaper than touching every machine word in a
// wide posting. Bound the direct representation even for very large banks.
// Domains only shrink along a branch, so conversion is one-way.
const sparseLimit = (index: DomainIndex): number => Math.max(8, Math.min(64, index.units));

type Spend = (units: number) => boolean;
const letterIndex = (answer: string, position: number) => answer.charCodeAt(position) - 65;
const popcounts = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
const rankBit = (rank: number) => 1n << BigInt(rank);

// BigInt's base-16 representation consists of lowercase ASCII digits.
const hexNibble = (hex: string, position: number): number => {
  const code = hex.charCodeAt(position);
  return code <= 57 ? code - 48 : code - 87;
};

// Visit set bits in canonical index order.
function* ranks(hex: string): IterableIterator<number> {
  for (let i = hex.length - 1; i >= 0; i--) {
    let nibble = hexNibble(hex, i);
    const base = (hex.length - 1 - i) * 4;
    while (nibble) {
      const bit = nibble & -nibble;
      yield base + 31 - Math.clz32(bit);
      nibble &= nibble - 1;
    }
  }
}

export type CrosswordRankOrder = {
  ranks: readonly number[];
  priorities: readonly number[];
};

// Convert the bitset once, then test each rank in the seeded permutation
// without a vocabulary-wide BigInt operation per candidate.
function* orderedRanks(bits: bigint, order: CrosswordRankOrder): IterableIterator<number> {
  const hex = bits.toString(16);
  for (const rank of order.ranks) {
    const position = hex.length - 1 - Math.floor(rank / 4);
    if (position >= 0 && (hexNibble(hex, position) & (1 << (rank & 3)))) yield rank;
  }
}

export const crosswordDomainRanks = (
  domain: CrosswordDomain, order?: CrosswordRankOrder,
): IterableIterator<number> => {
  if ("ranks" in domain) return order
    ? [...domain.ranks].sort((a, b) => order.priorities[a] - order.priorities[b])[Symbol.iterator]()
    : domain.ranks[Symbol.iterator]();
  return order ? orderedRanks(domain.bits, order) : ranks(domain.bits.toString(16));
};

// Input is a nonempty length group of unique, approved A-Z grid forms.
export const createCrosswordDomain = (records: readonly CrosswordAnswer[]): CrosswordDomain => {
  const length = records[0].answer.length;
  const units = Math.ceil(records.length / 32);
  // Build in mutable machine words: repeated BigInt OR during indexing
  // would copy a growing immutable posting for every candidate.
  const words = Array.from({ length }, () =>
    Array.from({ length: 26 }, () => new Uint32Array(units)));
  const masks = Array<number>(length).fill(0);
  const byAnswer = new Map<string, number>();
  records.forEach((record, rank) => {
    const word = rank >>> 5;
    const bit = 1 << (rank & 31);
    byAnswer.set(record.answer, rank);
    for (let position = 0; position < length; position++) {
      const letter = letterIndex(record.answer, position);
      words[position][letter][word] |= bit;
      masks[position] |= 1 << letter;
    }
  });
  // Convert each completed little-endian posting once; preserve rank zero
  // as the least significant bit, including partial final machine words.
  const positions = words.map(row => row.map(posting => BigInt("0x" +
    Array.from(posting).reverse().map(word => word.toString(16).padStart(8, "0")).join(""))));
  const index = { records, positions, byAnswer, units };
  const base = { index, size: records.length, masks };
  return records.length <= sparseLimit(index)
    ? { ...base, ranks: records.map((_, rank) => rank) }
    : { ...base, bits: rankBit(records.length) - 1n };
};

const fromRanks = (index: DomainIndex, ranks: readonly number[], spend: Spend): SparseDomain | null => {
  if (!ranks.length) return null;
  const length = index.records[0].answer.length;
  if (!spend(ranks.length * length)) return null;
  const masks = Array<number>(length).fill(0);
  for (const rank of ranks) {
    const answer = index.records[rank].answer;
    for (let position = 0; position < length; position++) {
      masks[position] |= 1 << letterIndex(answer, position);
    }
  }
  return { index, ranks, size: ranks.length, masks };
};

const filterSparse = (domain: SparseDomain, keep: (rank: number) => boolean, spend: Spend): CrosswordDomain | null => {
  if (!spend(domain.size)) return null;
  const survivors = domain.ranks.filter(keep);
  return survivors.length === domain.size ? domain : fromRanks(domain.index, survivors, spend);
};

// A domain can only lose candidates. Intersect its bitset with the immutable
// positional postings to recover exact support. A surviving singleton
// letter cannot disappear; the restricted position is already exact. For
// explicit answer exclusions only letters of excluded words can lose support.
const withBits = (
  domain: IndexedDomain, bits: bigint, spend: Spend,
  knownPosition = -1, affectedMasks?: readonly number[],
): CrosswordDomain | null => {
  if (!bits) return null;
  if (bits === domain.bits) return domain;
  const { index } = domain;
  if (!spend(index.units)) return null;
  const hex = bits.toString(16);
  let size = 0;
  for (let i = 0; i < hex.length; i++) size += popcounts[hexNibble(hex, i)];
  if (size <= sparseLimit(index)) return fromRanks(index, [...ranks(hex)], spend);
  const masks = [...domain.masks];
  for (let position = 0; position < masks.length; position++) {
    if (position === knownPosition || (masks[position] & (masks[position] - 1)) === 0) continue;
    let possible = masks[position] & (affectedMasks?.[position] ?? masks[position]);
    while (possible) {
      const bit = possible & -possible;
      possible &= possible - 1;
      if (!spend(index.units)) return null;
      if (!(bits & index.positions[position][31 - Math.clz32(bit)])) masks[position] &= ~bit;
    }
  }
  return { index, bits, size, masks };
};

export const restrictCrosswordDomain = (
  domain: CrosswordDomain, position: number, allowed: number, spend: Spend,
): CrosswordDomain | null => {
  const supported = domain.masks[position];
  const retained = supported & allowed;
  if (!retained) return null;
  const removed = supported & ~allowed;
  if (!removed) return domain;
  if ("ranks" in domain) return filterSparse(domain, rank =>
    (allowed & (1 << letterIndex(domain.index.records[rank].answer, position))) !== 0, spend);
  const countLetters = (mask: number) => {
    let count = 0;
    for (; mask; mask &= mask - 1) count++;
    return count;
  };
  // The two expressions are equivalent on this domain. Visit the smaller
  // posting union, particularly when a crossing fixes a single letter.
  const keep = countLetters(retained) <= countLetters(removed);
  let pending = keep ? retained : removed;
  let union = 0n;
  while (pending) {
    const bit = pending & -pending;
    pending &= pending - 1;
    if (!spend(domain.index.units)) return null;
    union |= domain.index.positions[position][31 - Math.clz32(bit)];
  }
  if (!spend(domain.index.units)) return null;
  const masks = [...domain.masks];
  masks[position] = retained;
  return withBits({ ...domain, masks }, domain.bits & (keep ? union : ~union), spend, position);
};

export const excludeCrosswordDomainAnswers = (
  domain: CrosswordDomain, answers: readonly string[], spend: Spend,
): CrosswordDomain | null => {
  if ("ranks" in domain) return filterSparse(domain,
    rank => !answers.includes(domain.index.records[rank].answer), spend);
  let excluded = 0n;
  const affected = Array<number>(domain.masks.length).fill(0);
  for (const answer of answers) {
    const rank = domain.index.byAnswer.get(answer);
    if (rank === undefined) continue;
    excluded |= rankBit(rank);
    for (let position = 0; position < affected.length; position++) {
      affected[position] |= 1 << letterIndex(answer, position);
    }
  }
  if (!excluded) return domain;
  if (!spend(domain.index.units)) return null;
  return withBits(domain, domain.bits & ~excluded, spend, -1, affected);
};

export const chooseCrosswordDomainAnswer = (
  domain: CrosswordDomain, rank: number, spend: Spend,
): CrosswordDomain | null => {
  const present = "ranks" in domain ? domain.ranks.includes(rank) : Boolean(domain.bits & rankBit(rank));
  if (!present) return null;
  return domain.size === 1 ? domain : fromRanks(domain.index, [rank], spend);
};

export const firstCrosswordDomainAnswer = (domain: CrosswordDomain): CrosswordAnswer =>
  domain.index.records[crosswordDomainRanks(domain).next().value!];
