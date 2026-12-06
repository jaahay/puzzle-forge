import { buildCrosswordTopology, type CrosswordAnswer, type CrosswordTopology } from "./model";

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

export const fillCrosswordTopology = (
  topology: CrosswordTopology,
  byLength: ReadonlyMap<number, readonly CrosswordAnswer[]>,
  budget: CrosswordSearchBudget,
): CrosswordFill | null => {
  const { entries, blocks } = topology;
  const crossings = buildCrossings(topology);
  const spend = (count: number) => {
    if (budget.remaining < count) {
      budget.remaining = 0;
      return false;
    }
    budget.remaining -= count;
    return true;
  };
  const makeDomain = (records: readonly CrosswordAnswer[]): Domain | null => {
    if (!records.length || !spend(records.length)) return null;
    const masks = Array<number>(records[0].answer.length).fill(0);
    for (const record of records) {
      for (let position = 0; position < masks.length; position++) {
        masks[position] |= letterBit(record.answer, position);
      }
    }
    return { records, masks };
  };

  // Initial domains of the same length share one immutable representation.
  const byLengthDomain = new Map<number, Domain>();
  const initial: Domain[] = [];
  for (const entry of entries) {
    const length = entry.cells.length;
    let domain = byLengthDomain.get(length);
    if (!domain) {
      const created = makeDomain(byLength.get(length) ?? []);
      if (!created) return null;
      domain = created;
      byLengthDomain.set(length, domain);
    }
    initial.push(domain);
  }

  // Propagate letter support even when neither crossing entry has been assigned.
  // Domain records retain the original seeded ordering throughout the search.
  const propagate = (domains: Domain[], changed: readonly number[]): boolean => {
    const queue = [...changed];
    const queued = new Set(queue);
    const restrict = (index: number, keep: (record: CrosswordAnswer) => boolean): boolean => {
      const previous = domains[index];
      if (!spend(previous.records.length)) return false;
      const records = previous.records.filter(keep);
      if (records.length === previous.records.length) return true;
      const next = makeDomain(records);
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
          (allowed & letterBit(record.answer, crossing.neighborPosition)) !== 0)) return false;
      }
      if (domain.records.length !== 1) continue;
      const answer = domain.records[0].answer;
      // A forced answer excludes its spelling and obvious inflections elsewhere.
      for (let other = 0; other < domains.length; other++) {
        if (other === index || Math.abs(domains[other].masks.length - answer.length) > 2) continue;
        if (!restrict(other, record =>
          record.answer !== answer && !areNearDuplicateCrosswordAnswers(record.answer, answer))) return false;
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
  const letters = blocks.map(block => block ? "#" : "");
  entries.forEach((entry, index) => entry.cells.forEach((cell, position) => {
    letters[cell] = answers[index].answer[position];
  }));
  return { solution: letters.join(""), answers };
};

const readTopology = (blocks: readonly boolean[], width: number, height: number): CrosswordTopology | null => {
  const rows = Array.from({ length: height }, (_, row) =>
    blocks.slice(row * width, (row + 1) * width).map(block => block ? "#" : ".").join(""));
  try {
    return buildCrosswordTopology(rows);
  } catch {
    // Proposed block placement may introduce a short run or disconnected area.
    return null;
  }
};

// Produce valid candidate geometries lazily. Symmetry is an aesthetic
// preference, not a requirement; periodic asymmetric attempts broaden the
// search space, notably for even and narrow rectangular dimensions.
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
  const area = width * height;
  const seen = new Set<string>();
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const symmetric = attempt % 3 !== 2;
    const blocks = Array<boolean>(area).fill(false);
    const positions = shuffleCrosswordCandidates(
      Array.from({ length: symmetric ? Math.ceil(area / 2) : area }, (_, index) => index), random);
    const target = Math.floor(area * (0.21 + random() * 0.08));
    let count = 0;
    for (const cell of positions) {
      const mirror = symmetric ? area - 1 - cell : cell;
      const added = cell === mirror ? 1 : 2;
      if (count + added > target) continue;
      blocks[cell] = blocks[mirror] = true;
      if (readTopology(blocks, width, height)) count += added;
      else blocks[cell] = blocks[mirror] = false;
    }
    const topology = readTopology(blocks, width, height);
    if (!topology || count === 0 ||
        topology.entries.some(entry => !availableLengths.has(entry.cells.length))) continue;
    const key = blocks.map(block => block ? "#" : ".").join("");
    if (seen.has(key)) continue;
    seen.add(key);
    yield topology;
  }
}
