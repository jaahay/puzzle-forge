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

export const rankWordGuessStarter = (guess: string, bank: WordGuessWordBank): WordGuessStarterRank => {
  const buckets = new Map<string, number>();

  for (const answer of bank.answers) {
    const pattern = getPatternKey(answer, guess);
    buckets.set(pattern, (buckets.get(pattern) ?? 0) + 1);
  }

  const bucketSizes = [...buckets.values()];
  const weightedTotal = bucketSizes.reduce((total, size) => total + size * size, 0);
  const averageRemaining = bank.answers.length === 0 ? 0 : weightedTotal / bank.answers.length;
  const worstBucket = bucketSizes.length === 0 ? 0 : Math.max(...bucketSizes);

  return { guess, averageRemaining, worstBucket };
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
