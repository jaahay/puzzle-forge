import { createRandom, normalizeSeed } from "../shared";
import { prepareCrosswordBank } from "./bank";
import { fullSizeAnchorTopologies, generateSymmetricAnchorTopologies } from "./anchorTopologies";
import { buildCrosswordTopology, isCrosswordDimension, type CrosswordBoard, type CrosswordAnswer } from "./model";
import { CrosswordVocabulary, createCrosswordSearchOrder, findCrosswordFill, generateCrosswordPortfolio, shuffleCrosswordCandidates, usesFullSizePortfolio, describeCrosswordTopology, type CrosswordConstruction } from "./construction";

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
const fullSizeInitialWorkPerLayout = 12_000_000;
const fullSizeMaxDomainWork = 180_000_000;

// Prefer richer composition among successful alternatives, never reject a
// valid fill solely because its geometry is less desirable.
const compositionPreference = (candidate: CrosswordConstruction): number => {
  const stats = describeCrosswordTopology(candidate.topology);
  const anchors = candidate.topology.entries.filter(entry => entry.cells.length >= 9).length;
  return stats.openFraction + (1 - stats.shortFraction) * 0.65 + Math.min(2, anchors) * 0.06
    + (stats.rotationallySymmetric ? 0.05 : 0);
};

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
  const order = createCrosswordSearchOrder(vocabulary,
    length => createRandom(`${generationSeed}:answers:${length}`));
  const compact = width === 5 && height === 5;
  const topologies = compact
    ? shuffleCrosswordCandidates(compactTopologies, createRandom(`${generationSeed}:geometry`))
    : generateCrosswordPortfolio(width, height, new Set(vocabulary.byLength.keys()), generationSeed);
  // Procedural portfolios have many more alternatives than the seven
  // curated compact layouts. Explore more distinct geometries before
  // exhausting the shared allowance; sparse portfolios can still deepen.
  const fullSize = usesFullSizePortfolio(width, height);
  const initialWork = compact ? compactInitialWorkPerLayout
    : fullSize ? fullSizeInitialWorkPerLayout : proceduralInitialWorkPerLayout;
  const budget = { remaining: fullSize ? fullSizeMaxDomainWork : maxDomainWork };
  let candidate = findCrosswordFill(topologies, vocabulary, budget, initialWork, undefined, order);
  // A deterministic restart explores a different geometry and answer order,
  // rather than repeating the failed prefix or substituting dimensions.
  const retry = (suffix: string, allowance: number, perLayout: number) => {
    const stream = generationSeed + suffix;
    const remaining = { remaining: allowance };
    const fill = findCrosswordFill(
      generateCrosswordPortfolio(width, height, new Set(vocabulary.byLength.keys()), stream),
      vocabulary, remaining, perLayout, undefined,
      createCrosswordSearchOrder(vocabulary, length => createRandom(`${stream}:answers:${length}`)));
    return { fill, spent: allowance - remaining.remaining };
  };
  if (!candidate && !compact) {
    // Only failed procedural constructions receive the additional allowance.
    candidate = retry(":recovery", maxDomainWork, initialWork).fill;
  } else if (candidate && !compact) {
    // Give long-entry geometries an independent opportunity without
    // risking the viable procedural fill or increasing its total budget.
    if (fullSize && Math.min(width, height) >= 9 && (width % 2 || height % 2) && budget.remaining) {
      const allowance = Math.min(budget.remaining, initialWork * 4);
      const local = { remaining: allowance };
      const squareAnchorPortfolio = width === 15 && height === 15;
      const anchored = squareAnchorPortfolio ? findCrosswordFill(
        shuffleCrosswordCandidates(fullSizeAnchorTopologies, createRandom(`${generationSeed}:anchors`)),
        vocabulary, local, initialWork, undefined, order) : null;
      if (anchored && compositionPreference(anchored) > compositionPreference(candidate)) candidate = anchored;
      // Preserve successful fixed anchors where available. Other eligible
      // dimensions use procedural challengers directly, within the same budget.
      if ((!squareAnchorPortfolio || anchored) && local.remaining >= initialWork) {
        for (const topology of generateSymmetricAnchorTopologies(width, height, new Set(vocabulary.byLength.keys()), generationSeed)) {
          if (local.remaining < initialWork) break;
          const proposal = { remaining: initialWork };
          const challenger = findCrosswordFill([topology], vocabulary, proposal, initialWork, undefined, order);
          local.remaining -= initialWork - proposal.remaining;
          if (challenger && compositionPreference(challenger) > compositionPreference(candidate)) candidate = challenger;
          if (local.remaining < initialWork) break;
        }
      }
      budget.remaining -= allowance - local.remaining;
    }
    // Spend at most the unused primary allowance. Larger boards retain two
    // challengers; a smaller noncompact board dominated by three-letter
    // entries receives one smaller challenger. Keep its original fill unless
    // the alternative genuinely reduces short-entry dependence without
    // sacrificing mean entry length, and improves composition.
    const larger = width * height >= 64;
    const primaryStats = describeCrosswordTopology(candidate.topology);
    const streams = larger ? [":recovery", ":recovery:2"] : primaryStats.shortFraction > 0.5 ? [":recovery"] : [];
    for (const suffix of streams) {
      const allowance = Math.min(budget.remaining, initialWork * (larger ? 4 : 2));
      if (!allowance) break;
      const alternative = retry(suffix, allowance, initialWork);
      budget.remaining -= alternative.spent;
      if (!alternative.fill) continue;
      if (!larger) {
        const stats = describeCrosswordTopology(alternative.fill.topology);
        if (stats.shortFraction >= primaryStats.shortFraction ||
            (stats.entryLengths[3] ?? 0) >= (primaryStats.entryLengths[3] ?? 0) ||
            stats.meanLength < primaryStats.meanLength) continue;
      }
      if (compositionPreference(alternative.fill) > compositionPreference(candidate)) {
        candidate = alternative.fill;
      }
    }
  }
  if (!candidate) throw new Error(`Could not construct a valid ${width} × ${height} Crossword from the approved clue bank.`);
  const { blocks, numbers, entries } = candidate.topology;
  const { solution } = candidate;
  const filledEntries = entries.map((entry, index) => ({ ...entry, clue: selectClue(candidate.answers[index], generationSeed) }));
  // Progress depends on fill and geometry, not the displayed clues.
  const checksum = JSON.stringify(["crossword", width, height, solution]);
  return { seed: normalizedSeed, width, height, blocks, numbers, entries: filledEntries, solution, checksum };
};
