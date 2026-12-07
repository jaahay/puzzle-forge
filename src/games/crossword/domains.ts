import type { CrosswordAnswer } from "./model";

// Candidate rank is its position in the caller's seeded, unique spelling
// order. One immutable index per length is reusable across every layout.
type DomainIndex = {
  records: readonly CrosswordAnswer[];
  positions: readonly (readonly bigint[])[];
  byAnswer: ReadonlyMap<string, number>;
  units: number;
};

export type CrosswordDomain = {
  index: DomainIndex;
  bits: bigint;
  size: number;
  masks: readonly number[];
};

type Spend = (units: number) => boolean;
const letterIndex = (answer: string, position: number) => answer.charCodeAt(position) - 65;
const popcounts = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
const rankBit = (rank: number) => 1n << BigInt(rank);

// Visit set bits in the original candidate order, not lexical or hash order.
function* ranks(bits: bigint): IterableIterator<number> {
  const hex = bits.toString(16);
  for (let i = hex.length - 1; i >= 0; i--) {
    const nibble = Number.parseInt(hex[i], 16);
    for (let bit = 0; bit < 4; bit++) {
      if (nibble & (1 << bit)) yield (hex.length - 1 - i) * 4 + bit;
    }
  }
}

export const crosswordDomainRanks = (domain: CrosswordDomain): IterableIterator<number> => ranks(domain.bits);

// Input is a nonempty length group of unique, approved A-Z grid forms.
export const createCrosswordDomain = (records: readonly CrosswordAnswer[]): CrosswordDomain => {
  const length = records[0].answer.length;
  const positions = Array.from({ length }, () => Array<bigint>(26).fill(0n));
  const masks = Array<number>(length).fill(0);
  const byAnswer = new Map<string, number>();
  records.forEach((record, rank) => {
    const bit = rankBit(rank);
    byAnswer.set(record.answer, rank);
    for (let position = 0; position < length; position++) {
      const letter = letterIndex(record.answer, position);
      positions[position][letter] |= bit;
      masks[position] |= 1 << letter;
    }
  });
  return {
    index: { records, positions, byAnswer, units: Math.ceil(records.length / 32) },
    bits: rankBit(records.length) - 1n,
    size: records.length,
    masks,
  };
};

// A domain can only lose candidates. Intersect its bitset with the immutable
// positional postings to recover exact support, checking only letters that
// were previously possible. Small domains are cheaper to inspect directly.
const withBits = (domain: CrosswordDomain, bits: bigint, spend: Spend): CrosswordDomain | null => {
  if (!bits) return null;
  if (bits === domain.bits) return domain;
  const { index } = domain;
  if (!spend(index.units)) return null;
  let size = 0;
  for (const digit of bits.toString(16)) size += popcounts[Number.parseInt(digit, 16)];
  const masks = Array<number>(domain.masks.length).fill(0);
  if (size <= 8) {
    if (!spend(size * masks.length)) return null;
    for (const rank of ranks(bits)) {
      const answer = index.records[rank].answer;
      for (let position = 0; position < masks.length; position++) {
        masks[position] |= 1 << letterIndex(answer, position);
      }
    }
  } else {
    for (let position = 0; position < masks.length; position++) {
      let possible = domain.masks[position];
      while (possible) {
        const bit = possible & -possible;
        possible &= possible - 1;
        if (!spend(index.units)) return null;
        if (bits & index.positions[position][31 - Math.clz32(bit)]) masks[position] |= bit;
      }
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
  return withBits({ ...domain, masks }, domain.bits & (keep ? union : ~union), spend);
};

export const excludeCrosswordDomainAnswers = (
  domain: CrosswordDomain, answers: readonly string[], spend: Spend,
): CrosswordDomain | null => {
  let excluded = 0n;
  for (const answer of answers) {
    const rank = domain.index.byAnswer.get(answer);
    if (rank !== undefined) excluded |= rankBit(rank);
  }
  if (!excluded) return domain;
  if (!spend(domain.index.units)) return null;
  return withBits(domain, domain.bits & ~excluded, spend);
};

export const chooseCrosswordDomainAnswer = (
  domain: CrosswordDomain, rank: number, spend: Spend,
): CrosswordDomain | null => withBits(domain, domain.bits & rankBit(rank), spend);

export const firstCrosswordDomainAnswer = (domain: CrosswordDomain): CrosswordAnswer =>
  domain.index.records[ranks(domain.bits).next().value!];
