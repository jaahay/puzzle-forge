import { createRandom, normalizeSeed } from "../shared";
import { prepareCrosswordBank } from "./bank";
import { buildCrosswordTopology, isCrosswordDimension, type CrosswordBoard, type CrosswordAnswer } from "./model";
import { CrosswordVocabulary, createCrosswordSearchOrder, findCrosswordFill, generateCrosswordTopologies, shuffleCrosswordCandidates } from "./construction";

// Distinct connected, fully checked 5×5 geometries with viable curated fills.
// Do not count transpositions or reflections alone as meaningful variety.
const compactTopologies = [
  ["##...", "#....", ".....", "....#", "...##"],
  ["##...", "##...", ".....", "...##", "...##"],
  ["##...", "##...", ".....", "....#", "...##"],
  ["##...", "#....", ".....", "....#", "....#"],
  ["##...", "##...", ".....", "....#", "....#"],
  ["#...#", ".....", ".....", ".....", "#...#"],
  ["##...", ".....", ".....", ".....", "...##"],
].map(buildCrosswordTopology);
// The small curated portfolio and procedural layouts use one fill solver.
// Deterministic resource bounds protect interactive generation.
const compactInitialWorkPerLayout = 6_000_000;
const proceduralInitialWorkPerLayout = 3_000_000;
const maxDomainWork = 42_000_000;

export { areNearDuplicateCrosswordAnswers } from "./construction";

// Give each sense an equal opportunity, then select one formulation. A
// separate seed stream means clue edits cannot change the constructed fill.
const selectClue = (record: CrosswordAnswer, seed: string): string => {
  const random = createRandom(`${seed}:clue:${record.answer}`);
  const sense = record.senses[Math.floor(random() * record.senses.length)];
  return sense.clues[Math.floor(random() * sense.clues.length)];
};

export const generateCrossword = (
  seed: string, width: number, height: number, bank: unknown,
): CrosswordBoard => {
  if (!isCrosswordDimension(width) || !isCrosswordDimension(height)) {
    throw new Error("Invalid Crossword dimensions.");
  }
  const normalizedSeed = normalizeSeed(seed);
  const generationSeed = `crossword:${width}x${height}:${normalizedSeed}`;
  const vocabulary = bank instanceof CrosswordVocabulary ? bank : prepareCrosswordBank(bank);
  const geometryRandom = createRandom(`${generationSeed}:geometry`);
  const order = createCrosswordSearchOrder(vocabulary,
    length => createRandom(`${generationSeed}:answers:${length}`));
  const compact = width === 5 && height === 5;
  const topologies = compact
    ? shuffleCrosswordCandidates(compactTopologies, geometryRandom)
    : generateCrosswordTopologies(width, height, new Set(vocabulary.byLength.keys()), geometryRandom);
  // Procedural portfolios have many more alternatives than the seven
  // curated compact layouts. Explore more distinct geometries before
  // exhausting the shared allowance; sparse portfolios can still deepen.
  const initialWork = compact ? compactInitialWorkPerLayout : proceduralInitialWorkPerLayout;
  const candidate = findCrosswordFill(topologies, vocabulary,
    { remaining: maxDomainWork }, initialWork, undefined, order);
  if (!candidate) throw new Error(`Could not construct a valid ${width} × ${height} Crossword from the approved clue bank.`);
  const { blocks, numbers, entries } = candidate.topology;
  const { solution } = candidate;
  const filledEntries = entries.map((entry, index) => ({ ...entry, clue: selectClue(candidate.answers[index], generationSeed) }));
  // Progress depends on fill and geometry, not the displayed clues.
  const checksum = JSON.stringify(["crossword", width, height, solution]);
  return { seed: normalizedSeed, width, height, blocks, numbers, entries: filledEntries, solution, checksum };
};
