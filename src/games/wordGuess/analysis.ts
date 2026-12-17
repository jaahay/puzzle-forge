import { scoreWordGuess } from "./feedback";
import type { WordGuessWordBank } from "./words";

export type WordGuessCandidateStep = {
  guess: string;
  before: number;
  after: number;
  eliminated: number;
};

export type WordGuessStarterRank = {
  guess: string;
  averageRemaining: number;
  worstBucket: number;
};

export type WordGuessAnalysis = {
  candidateCount: number;
  currentCandidates: string[];
  steps: WordGuessCandidateStep[];
  bestStarter: WordGuessStarterRank;
};

const getPatternKey = (answer: string, guess: string) => scoreWordGuess(answer, guess).join("");

const analyzeCandidates = (answer: string, guesses: readonly string[], bank: WordGuessWordBank) => {
  let candidates = [...bank.answers];
  const steps = guesses.map((guess) => {
    const before = candidates.length;
    const pattern = getPatternKey(answer, guess);
    candidates = candidates.filter(candidate => getPatternKey(candidate, guess) === pattern);
    const after = candidates.length;
    return { guess, before, after, eliminated: before - after };
  });
  return { candidates, steps };
};

export const getWordGuessCandidates = (answer: string, guesses: readonly string[], bank: WordGuessWordBank) =>
  analyzeCandidates(answer, guesses, bank).candidates;

export const getWordGuessCandidateSteps = (answer: string, guesses: readonly string[], bank: WordGuessWordBank) =>
  analyzeCandidates(answer, guesses, bank).steps;

const rankGuessAgainst = (guess: string, candidates: readonly string[]): WordGuessStarterRank => {
  const buckets = new Map<string, number>();

  for (const answer of candidates) {
    const pattern = getPatternKey(answer, guess);
    buckets.set(pattern, (buckets.get(pattern) ?? 0) + 1);
  }

  const bucketSizes = [...buckets.values()];
  const weightedTotal = bucketSizes.reduce((total, size) => total + size * size, 0);
  const averageRemaining = candidates.length === 0 ? 0 : weightedTotal / candidates.length;
  const worstBucket = bucketSizes.length === 0 ? 0 : Math.max(...bucketSizes);

  return { guess, averageRemaining, worstBucket };
};

export const rankWordGuessStarter = (guess: string, bank: WordGuessWordBank): WordGuessStarterRank =>
  rankGuessAgainst(guess, bank.answers);

// Suggest a plausible answer using only the candidate set inferred from
// revealed feedback. Evaluate at most 32 evenly spaced candidates from
// the canonical bank order against all remaining answers. This is a useful
// bounded suggestion, not a claim of optimal play over the full dictionary.
export const suggestWordGuess = (candidates: readonly string[]): string | null => {
  if (candidates.length <= 1) return candidates[0] ?? null;
  const sampleSize = Math.min(32, candidates.length);
  let best: WordGuessStarterRank | undefined;
  for (let index = 0; index < sampleSize; index += 1) {
    const guess = candidates[Math.floor(index * (candidates.length - 1) / (sampleSize - 1))];
    const rank = rankGuessAgainst(guess, candidates);
    if (!best || rank.averageRemaining < best.averageRemaining ||
        (rank.averageRemaining === best.averageRemaining && rank.worstBucket < best.worstBucket) ||
        (rank.averageRemaining === best.averageRemaining && rank.worstBucket === best.worstBucket && rank.guess < best.guess)) {
      best = rank;
    }
  }
  return best?.guess ?? null;
};

// Starter rankings are generated offline from the same lexical bank.
export const getBestWordGuessStarter = (bank: WordGuessWordBank): WordGuessStarterRank => ({
  guess: bank.starter.guess,
  averageRemaining: bank.starter.weightedTotal / bank.answers.length,
  worstBucket: bank.starter.worstBucket,
});

export const getWordGuessAnalysis = (answer: string, guesses: readonly string[], bank: WordGuessWordBank): WordGuessAnalysis => {
  const { candidates: currentCandidates, steps } = analyzeCandidates(answer, guesses, bank);
  const bestStarter = getBestWordGuessStarter(bank);

  return {
    candidateCount: currentCandidates.length,
    currentCandidates,
    steps,
    bestStarter,
  };
};
