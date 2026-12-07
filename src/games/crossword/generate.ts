import { createRandom, normalizeSeed } from "../shared";
import { prepareMiniCrosswordBank } from "./bank";
import { buildCrosswordTopology, type CrosswordBoard, type CrosswordAnswer } from "./model";
import { CrosswordVocabulary, createCrosswordSearchOrder, findCrosswordFill, shuffleCrosswordCandidates } from "./construction";

// Distinct connected, fully checked 5×5 geometries with viable curated fills.
// Do not count transpositions or reflections alone as meaningful variety.
const miniTopologies = [
  ["##...", "#....", ".....", "....#", "...##"],
  ["##...", "##...", ".....", "...##", "...##"],
  ["##...", "##...", ".....", "....#", "...##"],
  ["##...", "#....", ".....", "....#", "....#"],
  ["##...", "##...", ".....", "....#", "....#"],
  ["#...#", ".....", ".....", ".....", "#...#"],
  ["##...", ".....", ".....", ".....", "...##"],
].map(buildCrosswordTopology);
// Preserve the existing curated 5×5 topology inventory while the larger
// construction and platform integration are validated.
// Bitset work units are not comparable to the previous array inspections.
const maxDomainWorkPerLayout = 6_000_000;

export { areNearDuplicateCrosswordAnswers } from "./construction";

// Give each sense an equal opportunity, then select one formulation. A
// separate seed stream means clue edits cannot change the constructed fill.
const selectClue = (record: CrosswordAnswer, seed: string): string => {
  const random = createRandom(`crossword:mini:clue:${seed}:${record.answer}`);
  const sense = record.senses[Math.floor(random() * record.senses.length)];
  return sense.clues[Math.floor(random() * sense.clues.length)];
};

export const generateMiniCrossword = (seed: string, bank: unknown): CrosswordBoard => {
  const normalizedSeed = normalizeSeed(seed);
  const vocabulary = bank instanceof CrosswordVocabulary ? bank : prepareMiniCrosswordBank(bank);
  const geometryRandom = createRandom(`crossword:mini:geometry:${normalizedSeed}`);
  const order = createCrosswordSearchOrder(vocabulary,
    length => createRandom(`crossword:mini:answers:${normalizedSeed}:${length}`));
  const candidate = findCrosswordFill(shuffleCrosswordCandidates(miniTopologies, geometryRandom), vocabulary,
    { remaining: miniTopologies.length * maxDomainWorkPerLayout }, maxDomainWorkPerLayout, undefined, order);
  if (!candidate) throw new Error("Could not construct a valid Mini Crossword from the approved clue bank.");
  const { width, height, blocks, numbers, entries } = candidate.topology;
  const { solution } = candidate;
  const filledEntries = entries.map((entry, index) => ({ ...entry, clue: selectClue(candidate.answers[index], normalizedSeed) }));
  // Progress depends on the fill and geometry, not on the displayed clues.
  // The row-major solution includes blocks; entry geometry derives from them.
  const checksum = JSON.stringify(["mini", width, height, solution]);
  return { format: "mini", seed: normalizedSeed, width, height, blocks, numbers, entries: filledEntries, solution, checksum };
};
