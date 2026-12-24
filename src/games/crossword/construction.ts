import { buildCrosswordTopologyFromMask, isCrosswordMaskValid, isCrosswordMaskValidAfterBlocking, type CrosswordAnswer, type CrosswordTopology } from "./model";
import { createCrosswordRowMaskSampler } from "./rowTopology";
import { createRandom } from "../shared";
import { createCrosswordDomain, restrictCrosswordDomain, excludeCrosswordDomainAnswers,
  chooseCrosswordDomainAnswer, firstCrosswordDomainAnswer, crosswordDomainRanks,
  type CrosswordDomain, type CrosswordRankOrder } from "./domains";

export const shuffleCrosswordCandidates = <T>(values: readonly T[], random: () => number): T[] => {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

const suffixes = ["S", "ES", "D", "ED"] as const;

// Explicit, familiar irregular plurals with closely related spellings.
// Do not infer a relation from a general IS/ES or F/VES substitution:
// unrelated entries such as PARIS/PARES or MOTIF/MOTIVES can coexist.
const irregularPairs = [
  ["AXIS", "AXES"], ["BASIS", "BASES"], ["THESIS", "THESES"], ["ANALYSIS", "ANALYSES"],
  ["ELF", "ELVES"], ["HALF", "HALVES"], ["LEAF", "LEAVES"], ["SHELF", "SHELVES"],
  ["THIEF", "THIEVES"], ["LIFE", "LIVES"], ["WIFE", "WIVES"],
] as const;
const irregularVariants = new Map<string, string>(
  irregularPairs.flatMap(([singular, plural]): [string, string][] => [[singular, plural], [plural, singular]]),
);

// Avoid obvious repeated spelling variants, not all related words or senses.
export const areNearDuplicateCrosswordAnswers = (a: string, b: string) => {
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return irregularVariants.get(a) === b || suffixes.some(suffix => long === short + suffix);
};

type Crossing = { neighbor: number; position: number; neighborPosition: number };

const buildCrossings = (topology: CrosswordTopology): Crossing[][] => {
  const crossings: Crossing[][] = topology.entries.map(() => []);
  const memberships: { entry: number; position: number }[][] = topology.blocks.map(() => []);
  topology.entries.forEach((entry, index) => entry.cells.forEach((cell, position) => {
    memberships[cell].push({ entry: index, position });
  }));
  for (const members of memberships) {
    if (members.length !== 2) continue;
    const [a, b] = members;
    crossings[a.entry].push({ neighbor: b.entry, position: a.position, neighborPosition: b.position });
    crossings[b.entry].push({ neighbor: a.entry, position: b.position, neighborPosition: a.position });
  }
  return crossings;
};

export type CrosswordFill = {
  solution: string;
  answers: readonly CrosswordAnswer[];
};

// Charge deterministic bitset word operations and small-domain inspections,
// not elapsed time. Index preparation is separately bounded by the vocabulary.
export type CrosswordSearchBudget = { remaining: number };
export type CrosswordLayoutAttempt = { topology: CrosswordTopology; visits: number; outcome: "filled" | "contradiction" | "budget-exhausted" };

type Vocabulary = ReadonlyMap<number, readonly CrosswordAnswer[]>;

// A prepared vocabulary owns only immutable, seed-independent knowledge.
// Search-specific permutations and reduced domains never enter this cache.
const initialDomains = new WeakMap<readonly CrosswordAnswer[], CrosswordDomain>();

export class CrosswordVocabulary {
  constructor(readonly byLength: Vocabulary, readonly familiarity?: ReadonlyMap<string, number>) {}

  domain(length: number): CrosswordDomain {
    const records = this.byLength.get(length)!;
    let domain = initialDomains.get(records);
    if (!domain) {
      domain = createCrosswordDomain(records);
      initialDomains.set(records, domain);
    }
    return domain;
  }
}

export type CrosswordSearchOrder = (length: number) => CrosswordRankOrder;

// Derive each length's permutation independently, only when search needs
// it. Repeated layouts and retries use the same order without rebuilding it.
export const createCrosswordSearchOrder = (
  vocabulary: CrosswordVocabulary, randomForLength: (length: number) => () => number,
  rankPenalty?: (answer: string) => number,
): CrosswordSearchOrder => {
  const orders = new Map<number, CrosswordRankOrder>();
  return length => {
    let order = orders.get(length);
    if (!order) {
      const records = vocabulary.byLength.get(length)!;
      const count = records.length;
      let ranks = shuffleCrosswordCandidates(Array.from({ length: count }, (_, rank) => rank), randomForLength(length));
      // A preference shifts seeded priority without removing any candidate.
      if (rankPenalty) ranks = ranks.map((rank, priority) => ({
        rank, score: priority + count * rankPenalty(records[rank].answer),
      })).sort((a, b) => a.score - b.score).map(item => item.rank);
      const priorities = Array<number>(count);
      ranks.forEach((rank, priority) => { priorities[rank] = priority; });
      order = { ranks, priorities };
      orders.set(length, order);
    }
    return order;
  };
};

export const fillCrosswordTopology = (
  topology: CrosswordTopology,
  byLength: Vocabulary,
  budget: CrosswordSearchBudget,
): CrosswordFill | null => fillPreparedTopology(topology, new CrosswordVocabulary(byLength), budget);

const fillPreparedTopology = (
  topology: CrosswordTopology,
  vocabulary: CrosswordVocabulary,
  budget: CrosswordSearchBudget,
  order?: CrosswordSearchOrder,
): CrosswordFill | null => {
  if (!Number.isSafeInteger(budget.remaining) || budget.remaining < 0) throw new Error("Invalid crossword search budget.");
  if (!budget.remaining) return null;
  const { entries, blocks } = topology;
  const entriesByLength = new Map<number, number[]>();
  entries.forEach((entry, index) => {
    const length = entry.cells.length;
    const group = entriesByLength.get(length) ?? [];
    group.push(index);
    entriesByLength.set(length, group);
  });
  for (const [length, group] of entriesByLength) {
    if ((vocabulary.byLength.get(length)?.length ?? 0) < group.length) return null;
  }
  const crossings = buildCrossings(topology);
  const spend = (count: number) => {
    if (budget.remaining < count) {
      budget.remaining = 0;
      return false;
    }
    budget.remaining -= count;
    return true;
  };
  const initial = entries.map(entry => vocabulary.domain(entry.cells.length));
  // Contradictions identify difficult entries even when their domains are
  // restored by backtracking. Retain this bounded evidence within one fill
  // attempt, not across layouts, seeds or vocabulary instances.
  const conflictWeights = entries.map(() => 1);

  // Domains are immutable values. Backtracking copies only the entry array,
  // and every branch shares the original positional vocabulary postings.
  const propagate = (
    domains: CrosswordDomain[], changed: readonly number[],
    previous?: readonly CrosswordDomain[],
  ): boolean => {
    const queue = [...changed];
    const queued = new Set(queue);
    // The parent search state is already at a fixpoint. At initialization
    // there is no prior support. Keep the last propagated domain per entry
    // so multiple pending reductions are compared with the right baseline.
    const propagated: (CrosswordDomain | undefined)[] = previous
      ? [...previous] : Array<CrosswordDomain | undefined>(domains.length).fill(undefined);
    const replace = (index: number, next: CrosswordDomain | null, source: number): boolean => {
      if (!next) {
        // A budget interruption is not evidence of a contradictory pair.
        if (budget.remaining) {
          conflictWeights[index] = Math.min(9, conflictWeights[index] + 1);
          conflictWeights[source] = Math.min(9, conflictWeights[source] + 1);
        }
        return false;
      }
      if (next === domains[index]) return true;
      domains[index] = next;
      if (!queued.has(index)) {
        queued.add(index);
        queue.push(index);
      }
      return true;
    };

    while (queue.length) {
      // Propagate the most constrained pending entry first, so strong
      // restrictions can narrow other domains before their next visit.
      // Preserve stack order on ties; queued domains can shrink in place.
      let best = queue.length - 1;
      for (let j = best - 1; j >= 0; j--) {
        if (domains[queue[j]].size < domains[queue[best]].size) best = j;
      }
      const index = queue.splice(best, 1)[0];
      queued.delete(index);
      const domain = domains[index];
      const prior = propagated[index];
      propagated[index] = domain;
      for (const crossing of crossings[index]) {
        const allowed = domain.masks[crossing.position];
        if (prior?.masks[crossing.position] === allowed) continue;
        const neighbor = domains[crossing.neighbor];
        if (!replace(crossing.neighbor,
          restrictCrosswordDomain(neighbor, crossing.neighborPosition, allowed, spend), index)) return false;
      }
      if (domain.size !== 1 || prior?.size === 1) continue;
      const answer = firstCrosswordDomainAnswer(domain).answer;
      const forbiddenByLength = new Map<number, string[]>();
      const irregular = irregularVariants.get(answer);
      for (const word of [answer, ...suffixes.map(suffix => answer + suffix),
        ...suffixes.filter(suffix => answer.endsWith(suffix)).map(suffix => answer.slice(0, -suffix.length)),
        ...(irregular ? [irregular] : [])]) {
        const group = forbiddenByLength.get(word.length) ?? [];
        group.push(word);
        forbiddenByLength.set(word.length, group);
      }
      for (const [length, forbidden] of forbiddenByLength) {
        for (const other of entriesByLength.get(length) ?? []) {
          if (other === index) continue;
          if (!replace(other, excludeCrosswordDomainAnswers(domains[other], forbidden, spend), index)) return false;
        }
      }
    }
    return true;
  };

  const search = (domains: CrosswordDomain[]): readonly CrosswordAnswer[] | null => {
    if (!spend(1)) return null;
    let next = -1;
    for (let i = 0; i < domains.length; i++) {
      // Prefer small domains, tempered by the observed difficulty of their
      // constraints. Cross multiplication compares size/weight exactly.
      if (domains[i].size > 1 && (next < 0 ||
          domains[i].size * conflictWeights[next] < domains[next].size * conflictWeights[i])) next = i;
    }
    if (next < 0) return domains.map(firstCrosswordDomainAnswer);
    for (const rank of crosswordDomainRanks(domains[next], order?.(entries[next].cells.length))) {
      const singleton = chooseCrosswordDomainAnswer(domains[next], rank, spend);
      if (!singleton) return null;
      const branch = domains.slice();
      branch[next] = singleton;
      if (propagate(branch, [next], domains)) {
        const result = search(branch);
        if (result) return result;
      }
      if (budget.remaining <= 0) return null;
    }
    return null;
  };

  if (!propagate(initial, initial.map((_, index) => index))) return null;
  const answers = search(initial);
  if (!answers) return null;
  const letters: string[] = blocks.map(block => block ? "#" : "");
  entries.forEach((entry, index) => entry.cells.forEach((cell, position) => {
    letters[cell] = answers[index].answer[position];
  }));
  return { solution: letters.join(""), answers };
};

// A generated board must use its requested dimensions, not pad a smaller
// puzzle with an entirely blocked exterior row or column.
const spansBoard = (blocks: readonly boolean[], width: number, height: number): boolean =>
  blocks.slice(0, width).some(block => !block) &&
  blocks.slice((height - 1) * width).some(block => !block) &&
  blocks.some((block, cell) => !block && cell % width === 0) &&
  blocks.some((block, cell) => !block && cell % width === width - 1);

// Pure descriptive measures; a preference must not become a validity rule.
export const describeCrosswordTopology = (topology: CrosswordTopology) => {
  const { width, height, blocks, entries } = topology;
  const open = blocks.filter(block => !block).length;
  const short = entries.filter(entry => entry.cells.length === 3).length;
  const middle = entries.filter(entry => entry.cells.length >= 4 && entry.cells.length <= 9).length;
  const lengths = new Map<number, number>();
  for (const entry of entries) lengths.set(entry.cells.length, (lengths.get(entry.cells.length) ?? 0) + 1);
  // Count single-link row/column seams as a descriptive proxy for narrow
  // connections, not as a complete articulation-point analysis.
  let narrowSeams = 0;
  for (let row = 1; row < height; row++) {
    let links = 0;
    for (let col = 0; col < width; col++) if (!blocks[row * width + col] && !blocks[(row - 1) * width + col]) links++;
    if (links === 1) narrowSeams++;
  }
  for (let col = 1; col < width; col++) {
    let links = 0;
    for (let row = 0; row < height; row++) if (!blocks[row * width + col] && !blocks[row * width + col - 1]) links++;
    if (links === 1) narrowSeams++;
  }
  // Four fully open rows crossing four fully open columns form a tightly
  // coupled region of the constraint graph. Measure overlap, not a hard ban:
  // large open regions and long answers are legitimate crossword features.
  let denseWindows = 0;
  for (let row = 0; row + 3 < height; row++) {
    for (let col = 0; col + 3 < width; col++) {
      let dense = true;
      for (let dy = 0; dy < 4 && dense; dy++) {
        for (let dx = 0; dx < 4; dx++) {
          if (blocks[(row + dy) * width + col + dx]) { dense = false; break; }
        }
      }
      if (dense) denseWindows++;
    }
  }
  const windows = Math.max(0, width - 3) * Math.max(0, height - 3);
  return {
    openFraction: open / blocks.length,
    shortFraction: short / entries.length,
    middleFraction: middle / entries.length,
    denseWindowFraction: windows ? denseWindows / windows : 0,
    meanLength: entries.reduce((sum, entry) => sum + entry.cells.length, 0) / entries.length,
    rotationallySymmetric: blocks.every((block, cell) => block === blocks[blocks.length - 1 - cell]),
    narrowSeams,
    entryLengths: Object.fromEntries([...lengths].sort(([a], [b]) => a - b)),
  };
};

// A modest preference for openness, longer entries and rotational symmetry.
// No quality threshold or exclusion; the weights are exploratory. Compare
// within a small seed-ordered batch, not across the entire search space.
const topologyPreference = (topology: CrosswordTopology) => {
  const { blocks, entries } = topology;
  const openFraction = blocks.filter(block => !block).length / blocks.length;
  const shortFraction = entries.filter(entry => entry.cells.length === 3).length / entries.length;
  const symmetric = blocks.every((block, cell) => block === blocks[blocks.length - 1 - cell]);
  return openFraction + (1 - shortFraction) * 0.2 + (symmetric ? 0.05 : 0);
};

const validateTopologyRequest = (width: number, height: number, maxAttempts: number) => {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 3 || height < 3 ||
      !Number.isSafeInteger(width * height) || width * height > 441) {
    throw new Error("Invalid crossword dimensions.");
  }
  if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 0) throw new Error("Invalid topology attempt budget.");
};

// Diversify topology before spending heavily on fill. Single-cell cuts tend
// to preserve openness; compound cuts can create separated entry runs that
// cannot be reached through individually valid intermediate masks. Prefer
// rotational symmetry, with occasional asymmetric attempts for narrow/even
// boards. All accepted masks use the same structural validity predicate.
export function* generateCrosswordTopologies(
  width: number,
  height: number,
  availableLengths: ReadonlySet<number>,
  random: () => number,
  maxAttempts = 256,
): IterableIterator<CrosswordTopology> {
  validateTopologyRequest(width, height, maxAttempts);
  const area = width * height;
  // Whole-row proposals complement block cuts. Some use a shorter run
  // inventory to break up long, densely coupled entries; other proposals
  // retain the complete inventory, so this is not a restriction on fill.
  const maxDimension = Math.max(width, height);
  const fullRows = maxDimension >= 8 ? createCrosswordRowMaskSampler(width, height, availableLengths) : null;
  const shorterRows = fullRows ? createCrosswordRowMaskSampler(width, height,
    new Set([...availableLengths].filter(length => length <= Math.ceil(maxDimension * 2 / 3)))) : null;
  const seen = new Set<string>();
  const batch: CrosswordTopology[] = [];
  const takeBatch = () => batch.splice(0).sort((a, b) => topologyPreference(b) - topologyPreference(a));
  const openEligible = availableLengths.has(width) && availableLengths.has(height);
  let openPending = openEligible && maxAttempts > 0;
  const takeOpen = () => {
    openPending = false;
    return buildCrosswordTopologyFromMask(Array<boolean>(area).fill(false), width, height);
  };
  if (![...availableLengths].some(length => length >= 3 && length <= Math.min(width, height))) return;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    // Flush sparse batches too; a poor geometry domain should not force
    // speculative generation of the entire portfolio before trying fill.
    if (attempt > 0 && attempt % 8 === 0) {
      yield* takeBatch();
      if (openPending) yield takeOpen();
    }
    let blocks: boolean[];
    if (fullRows && attempt % 4 === 0) {
      const sampler = attempt % 8 === 0 ? shorterRows ?? fullRows : fullRows;
      const proposal = sampler(random);
      if (!proposal || !isCrosswordMaskValid(proposal, width, height)) continue;
      blocks = proposal;
    } else {
      const compound = attempt % 3 !== 0;
      const symmetric = attempt % 4 !== 3;
      blocks = Array<boolean>(area).fill(false);
      const target = Math.floor(area * (compound ? 0.22 + random() * 0.16 : 0.21 + random() * 0.08));
      const positions = shuffleCrosswordCandidates(Array.from({ length: area }, (_, index) => index), random);
      let count = 0;
      const propose = (cell: number, cutWidth: number, cutHeight: number) => {
        const row = Math.floor(cell / width);
        const col = cell % width;
        const added = new Set<number>();
        for (let y = row; y < Math.min(height, row + cutHeight); y++) {
          for (let x = col; x < Math.min(width, col + cutWidth); x++) {
            const index = y * width + x;
            if (!blocks[index]) added.add(index);
            const mirror = area - 1 - index;
            if (symmetric && !blocks[mirror]) added.add(mirror);
          }
        }
        if (!added.size || count + added.size > target) return;
        for (const index of added) blocks[index] = true;
        if (isCrosswordMaskValidAfterBlocking(blocks, width, height, added) && spansBoard(blocks, width, height)) count += added.size;
        else for (const index of added) blocks[index] = false;
      };
      // Random compound proposals first, then single-cell refinement. Each
      // attempt has a fixed linear proposal cap; no unbounded geometry retries.
      if (compound) {
        for (const cell of positions) propose(cell, 1 + Math.floor(random() * 3), 1 + Math.floor(random() * 3));
      }
      for (const cell of positions) propose(cell, 1, 1);
    }
    // The open mask has its own portfolio position. An identical blocked
    // mask has the same geometry and length demand, regardless of its cuts.
    if (!blocks.some(Boolean)) continue;
    const key = blocks.map(block => block ? "#" : ".").join("");
    if (seen.has(key)) continue;
    seen.add(key);
    const topology = buildCrosswordTopologyFromMask(blocks, width, height);
    if (topology.entries.some(entry => !availableLengths.has(entry.cells.length))) continue;
    batch.push(topology);
    if (batch.length === 3) {
      yield* takeBatch();
      // Open masks are legal even when blocked candidates exist. Give one
      // a chance early enough that a long sequence of blocked attempts
      // does not automatically exclude it from the fill budget.
      if (openPending) yield takeOpen();
    }
  }
  yield* takeBatch();
  if (openPending) yield takeOpen();
}

// Large grids benefit from several crossing structures, rather than spending
// the entire fill budget on long, tightly coupled runs. These are proposal
// families, not restrictions on the answers allowed in the resulting puzzle.
export const usesFullSizePortfolio = (width: number, height: number): boolean =>
  width * height >= 100;

export function* generateCrosswordPortfolio(
  width: number, height: number, availableLengths: ReadonlySet<number>,
  seed: string, maxAttempts = 256,
): IterableIterator<CrosswordTopology> {
  validateTopologyRequest(width, height, maxAttempts);
  const unrestricted = generateCrosswordTopologies(width, height, availableLengths,
    createRandom(`${seed}:geometry`), maxAttempts);
  if (!usesFullSizePortfolio(width, height)) {
    yield* unrestricted;
    return;
  }
  function* boundedRows(cap: number): IterableIterator<CrosswordTopology> {
    const random = createRandom(`${seed}:geometry:cap${cap}`);
    // Narrow bounded layouts need room to terminate vertical runs; the
    // unrestricted stream and wider boards retain their usual preference.
    const sampler = createCrosswordRowMaskSampler(width, height,
      new Set([...availableLengths].filter(length => length <= cap)), Math.min(width, height) <= 8);
    if (!sampler) return;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const mask = sampler(random);
      if (mask && isCrosswordMaskValid(mask, width, height)) {
        yield buildCrosswordTopologyFromMask(mask, width, height);
      }
    }
  }
  // Pull one candidate at a time. An exhausted family cannot prevent the
  // others from progressing, and a duplicate never consumes fill allowance.
  const streams = [boundedRows(8), boundedRows(7), boundedRows(6), unrestricted];
  const seen = new Set<string>();
  while (streams.length) {
    for (let index = 0; index < streams.length;) {
      const next = streams[index].next();
      if (next.done) {
        streams.splice(index, 1);
        continue;
      }
      index++;
      const key = next.value.blocks.join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      yield next.value;
    }
  }
}

export type CrosswordConstruction = CrosswordFill & { topology: CrosswordTopology };

// Shared portfolio policy for both curated and procedural topologies. A
// difficult layout must not consume all the puzzle's construction allowance.
export const findCrosswordFill = (
  topologies: Iterable<CrosswordTopology>,
  source: Vocabulary | CrosswordVocabulary,
  budget: CrosswordSearchBudget,
  visitsPerLayout: number,
  onAttempt?: (attempt: CrosswordLayoutAttempt) => void,
  order?: CrosswordSearchOrder,
): CrosswordConstruction | null => {
  if (!Number.isSafeInteger(budget.remaining) || budget.remaining < 0 ||
      !Number.isSafeInteger(visitsPerLayout) || visitsPerLayout <= 0) {
    throw new Error("Invalid crossword construction budget.");
  }
  if (!budget.remaining) return null;
  const vocabulary = source instanceof CrosswordVocabulary ? source : new CrosswordVocabulary(source);
  type DeferredLayout = { topology: CrosswordTopology; allowance: number };
  let deferred: DeferredLayout[] = [];
  const tryLayout = (topology: CrosswordTopology, allowance: number): CrosswordConstruction | null => {
    // Charge each attempted topology, even an immediate cardinality rejection.
    const local = { remaining: allowance - 1 };
    const result = fillPreparedTopology(topology, vocabulary, local, order);
    const visits = allowance - local.remaining;
    budget.remaining -= visits;
    onAttempt?.({ topology, visits, outcome: result ? "filled" : local.remaining === 0 ? "budget-exhausted" : "contradiction" });
    if (result) return { topology, ...result };
    if (local.remaining === 0) deferred.push({ topology, allowance });
    return null;
  };

  // Explore fresh layouts first. An inexpensive contradiction needs no retry.
  for (const topology of topologies) {
    const result = tryLayout(topology, Math.min(budget.remaining, visitsPerLayout));
    if (result) return result;
    if (!budget.remaining) return null;
  }

  // If the topology portfolio is sparse, unused total work may be enough
  // to solve a previously budget-limited layout. Deterministic deepening
  // restarts the search with a strictly larger allowance. This spends work
  // on replay, but needs no retained search trees or extra mutable state.
  while (budget.remaining && deferred.length) {
    const round = deferred;
    deferred = [];
    for (const { topology, allowance } of round) {
      if (budget.remaining <= allowance) continue;
      const nextAllowance = Math.min(budget.remaining, allowance * 2);
      const result = tryLayout(topology, nextAllowance);
      if (result) return result;
    }
  }
  return null;
};
