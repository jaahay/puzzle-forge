import { createRandom } from "../shared";
import { createCrosswordSearchOrder, findCrosswordFill, type CrosswordConstruction, type CrosswordSearchBudget, type CrosswordVocabulary } from "./construction";

// These are limited observations, not comprehensive ratings of familiarity
// or difficulty. In particular, names and phrases can be absent from both
// bands, and many abbreviations are not explicitly signalled by their clues.
const fillEvidence = (fill: CrosswordConstruction, familiarity: ReadonlyMap<string, number>) => {
  let known = 0;
  let shorthand = 0;
  const outside = Array<number>(fill.topology.blocks.length).fill(0);
  fill.answers.forEach((record, i) => {
    if (familiarity.has(record.answer)) known++;
    else for (const cell of fill.topology.entries[i].cells) outside[cell]++;
    if (record.answer.length <= 4 && record.senses.every(sense =>
      sense.clues.every(clue => /\b(?:for short|abbr\.?|abbreviation|initials|acronym|shorthand)\b/i.test(clue)))) shorthand++;
  });
  return { known, outsideCrossings: outside.filter(count => count === 2).length, shorthand };
};

// Explore one alternative fill of the chosen geometry, within the remaining
// construction allowance. Preserve the primary when evidence is inconclusive.
export const preferFamiliarCrosswordFill = (
  primary: CrosswordConstruction, vocabulary: CrosswordVocabulary,
  budget: CrosswordSearchBudget, maxWork: number, seed: string,
): CrosswordConstruction => {
  const familiarity = vocabulary.familiarity;
  const allowance = Math.min(budget.remaining, maxWork);
  if (!familiarity || !allowance) return primary;
  const before = fillEvidence(primary, familiarity);
  if (before.known * 2 >= primary.answers.length) return primary;
  const order = createCrosswordSearchOrder(vocabulary,
    length => createRandom(seed + ":fill-quality-pilot:answers:" + length),
    answer => 0.7 * (familiarity.get(answer) ?? 2));
  const local = { remaining: allowance };
  const alternative = findCrosswordFill([primary.topology], vocabulary, local, allowance, undefined, order);
  budget.remaining -= allowance - local.remaining;
  if (!alternative) return primary;
  const after = fillEvidence(alternative, familiarity);
  return after.known > before.known && after.outsideCrossings < before.outsideCrossings
    && after.shorthand <= before.shorthand ? alternative : primary;
};
