import { buildCrosswordTopology, isCrosswordMaskValid, type CrosswordAnswer, type CrosswordTopology } from "./model";

export const shuffleCrosswordCandidates = <T>(values: readonly T[], random: () => number): T[] => {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

const suffixes = ["S", "ES", "D", "ED"] as const;

// Avoid obvious repeated spelling variants, not all related words or senses.
export const areNearDuplicateCrosswordAnswers = (a: string, b: string) => {
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return suffixes.some(suffix => long === short + suffix);
};

type Domain = {
  records: readonly CrosswordAnswer[];
  // Bit i denotes support for letter A + i at the corresponding position.
  masks: readonly number[];
};

const letterBit = (answer: string, position: number) => 1 << (answer.charCodeAt(position) - 65);

// A restricted domain is a subset of its predecessor. Its letter support
// cannot grow. Once a position has witnessed all its possible letters, no
// further record can change that position's support. Stop when all positions
// are settled, but scan to the end for any support that might have disappeared.
// The caller supplies sound upper bounds and a deterministic work allowance.
export const collectCrosswordLetterSupport = (
  records: readonly CrosswordAnswer[],
  upperMasks: readonly number[],
  visit: () => boolean,
): readonly number[] | null => {
  const masks = Array<number>(upperMasks.length).fill(0);
  const pending = Array.from({ length: upperMasks.length }, (_, position) => position);
  for (const record of records) {
    if (!visit()) return null;
    for (let i = pending.length - 1; i >= 0; i--) {
      const position = pending[i];
      masks[position] |= letterBit(record.answer, position);
      if (masks[position] === upperMasks[position]) {
        pending[i] = pending[pending.length - 1];
        pending.pop();
      }
    }
    if (!pending.length) break;
  }
  return masks;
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

// Budget candidate inspections rather than elapsed time, so the same inputs
// produce the same outcome on different devices. Each inspection is bounded
// by answer length. A puzzle-level caller can share this budget across layouts.
export type CrosswordSearchBudget = { remaining: number };
export type CrosswordLayoutAttempt = { topology: CrosswordTopology; visits: number; outcome: "filled" | "contradiction" | "budget-exhausted" };

export const fillCrosswordTopology = (
  topology: CrosswordTopology,
  byLength: ReadonlyMap<number, readonly CrosswordAnswer[]>,
  budget: CrosswordSearchBudget,
): CrosswordFill | null => {
  if (!Number.isSafeInteger(budget.remaining) || budget.remaining < 0) throw new Error("Invalid crossword search budget.");
  const { entries, blocks } = topology;
  // All entries of a given length need distinct words. Reject obviously
  // undersupplied layouts before allocating domains or exploring crossings.
  const demand = new Map<number, number>();
  for (const entry of entries) demand.set(entry.cells.length, (demand.get(entry.cells.length) ?? 0) + 1);
  for (const [length, count] of demand) if ((byLength.get(length)?.length ?? 0) < count) return null;
  const crossings = buildCrossings(topology);
  const spend = (count: number) => {
    if (budget.remaining < count) {
      budget.remaining = 0;
      return false;
    }
    budget.remaining -= count;
    return true;
  };
  const makeDomain = (records: readonly CrosswordAnswer[], caps?: readonly number[]): Domain | null => {
    if (!records.length) return null;
    const masks = collectCrosswordLetterSupport(records,
      caps ?? Array<number>(records[0].answer.length).fill(0x3ffffff), () => spend(1));
    return masks ? { records, masks } : null;
  };

  // Initial domains of the same length share one immutable representation.
  const byLengthDomain = new Map<number, Domain>();
  const initial: Domain[] = [];
  // Candidate order is immutable and shared by every restricted domain of a length.
  const ranks = new Map<string, number>();
  for (const entry of entries) {
    const length = entry.cells.length;
    let domain = byLengthDomain.get(length);
    if (!domain) {
      const records = byLength.get(length) ?? [];
      if (!spend(records.length)) return null;
      records.forEach((record, index) => ranks.set(record.answer, index));
      const created = makeDomain(records);
      if (!created) return null;
      domain = created;
      byLengthDomain.set(length, domain);
    }
    initial.push(domain);
  }

  // A forced word excludes at most nine specific spellings. Binary-search
  // their original seeded ranks rather than repeatedly scanning large
  // domains that do not contain any of them.
  const contains = (domain: Domain, answer: string): boolean => {
    const rank = ranks.get(answer);
    if (rank === undefined) return false;
    let lo = 0;
    let hi = domain.records.length;
    while (lo < hi) {
      if (!spend(1)) return false;
      const mid = (lo + hi) >>> 1;
      if (ranks.get(domain.records[mid].answer)! < rank) lo = mid + 1;
      else hi = mid;
    }
    return domain.records[lo]?.answer === answer;
  };

  // Propagate letter support even when neither crossing entry has been assigned.
  // Domain records retain the original seeded ordering throughout the search.
  const propagate = (domains: Domain[], changed: readonly number[]): boolean => {
    const queue = [...changed];
    const queued = new Set(queue);
    const restrict = (index: number, keep: (record: CrosswordAnswer) => boolean, crossing?: { position: number; allowed: number }): boolean => {
      const previous = domains[index];
      if (!spend(previous.records.length)) return false;
      const records = previous.records.filter(keep);
      if (records.length === previous.records.length) return true;
      const caps = [...previous.masks];
      if (crossing) caps[crossing.position] &= crossing.allowed;
      const next = makeDomain(records, caps);
      if (!next) return false;
      domains[index] = next;
      if (!queued.has(index)) {
        queued.add(index);
        queue.push(index);
      }
      return true;
    };

    while (queue.length) {
      const index = queue.pop()!;
      queued.delete(index);
      const domain = domains[index];
      for (const crossing of crossings[index]) {
        const allowed = domain.masks[crossing.position];
        const neighbor = domains[crossing.neighbor];
        // No scan is needed if every supported neighbor letter is allowed.
        if ((neighbor.masks[crossing.neighborPosition] & ~allowed) === 0) continue;
        if (!restrict(crossing.neighbor, record =>
          (allowed & letterBit(record.answer, crossing.neighborPosition)) !== 0,
          { position: crossing.neighborPosition, allowed })) return false;
      }
      if (domain.records.length !== 1) continue;
      const answer = domain.records[0].answer;
      // Only these exact spellings can violate the all-different/variant rule.
      const forbidden = [answer, ...suffixes.map(suffix => answer + suffix),
        ...suffixes.filter(suffix => answer.endsWith(suffix)).map(suffix => answer.slice(0, -suffix.length))];
      for (let other = 0; other < domains.length; other++) {
        if (other === index || Math.abs(domains[other].masks.length - answer.length) > 2) continue;
        const affected = forbidden.some(word => word.length === domains[other].masks.length &&
          contains(domains[other], word));
        if (budget.remaining === 0) return false;
        if (affected && !restrict(other, record => !forbidden.includes(record.answer))) return false;
      }
    }
    return true;
  };

  const search = (domains: Domain[]): readonly CrosswordAnswer[] | null => {
    if (!spend(1)) return null;
    let next = -1;
    for (let i = 0; i < domains.length; i++) {
      if (domains[i].records.length > 1 &&
          (next < 0 || domains[i].records.length < domains[next].records.length)) next = i;
    }
    if (next < 0) return domains.map(domain => domain.records[0]);
    for (const record of domains[next].records) {
      const singleton = makeDomain([record]);
      if (!singleton) return null;
      const branch = domains.slice();
      branch[next] = singleton;
      if (propagate(branch, [next])) {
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

const readTopology = (blocks: readonly boolean[], width: number, height: number): CrosswordTopology =>
  buildCrosswordTopology(Array.from({ length: height }, (_, row) =>
    blocks.slice(row * width, (row + 1) * width).map(block => block ? "#" : ".").join("")));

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
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 3 || height < 3 ||
      !Number.isSafeInteger(width * height) || width * height > 441) {
    throw new Error("Invalid crossword dimensions.");
  }
  if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 0) throw new Error("Invalid topology attempt budget.");
  const area = width * height;
  const seen = new Set<string>();
  const batch: CrosswordTopology[] = [];
  const takeBatch = () => batch.splice(0).sort((a, b) => topologyPreference(b) - topologyPreference(a));
  const openEligible = availableLengths.has(width) && availableLengths.has(height);
  let openPending = openEligible && maxAttempts > 0;
  const takeOpen = () => {
    openPending = false;
    return readTopology(Array<boolean>(area).fill(false), width, height);
  };
  if (![...availableLengths].some(length => length >= 3 && length <= Math.min(width, height))) return;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    // Flush sparse batches too; a poor geometry domain should not force
    // speculative generation of the entire portfolio before trying fill.
    if (attempt > 0 && attempt % 8 === 0) {
      yield* takeBatch();
      if (openPending) yield takeOpen();
    }
    const compound = attempt % 3 !== 0;
    const symmetric = attempt % 4 !== 3;
    const blocks = Array<boolean>(area).fill(false);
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
      if (isCrosswordMaskValid(blocks, width, height) && spansBoard(blocks, width, height)) count += added.size;
      else for (const index of added) blocks[index] = false;
    };
    // Random compound proposals first, then single-cell refinement. Each
    // attempt has a fixed linear proposal cap; no unbounded geometry retries.
    if (compound) {
      for (const cell of positions) propose(cell, 1 + Math.floor(random() * 3), 1 + Math.floor(random() * 3));
    }
    for (const cell of positions) propose(cell, 1, 1);
    const topology = readTopology(blocks, width, height);
    if (!count || topology.entries.some(entry => !availableLengths.has(entry.cells.length))) continue;
    const key = blocks.map(block => block ? "#" : ".").join("");
    if (seen.has(key)) continue;
    seen.add(key);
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

export type CrosswordConstruction = CrosswordFill & { topology: CrosswordTopology };

// Shared portfolio policy for both curated and procedural topologies. A
// difficult layout must not consume all the puzzle's construction allowance.
export const findCrosswordFill = (
  topologies: Iterable<CrosswordTopology>,
  byLength: ReadonlyMap<number, readonly CrosswordAnswer[]>,
  budget: CrosswordSearchBudget,
  visitsPerLayout: number,
  onAttempt?: (attempt: CrosswordLayoutAttempt) => void,
): CrosswordConstruction | null => {
  if (!Number.isSafeInteger(budget.remaining) || budget.remaining < 0 ||
      !Number.isSafeInteger(visitsPerLayout) || visitsPerLayout <= 0) {
    throw new Error("Invalid crossword construction budget.");
  }
  if (!budget.remaining) return null;
  type DeferredLayout = { topology: CrosswordTopology; allowance: number };
  let deferred: DeferredLayout[] = [];
  const tryLayout = (topology: CrosswordTopology, allowance: number): CrosswordConstruction | null => {
    // Charge each attempted topology, even an immediate cardinality rejection.
    const local = { remaining: allowance - 1 };
    const result = fillCrosswordTopology(topology, byLength, local);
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
