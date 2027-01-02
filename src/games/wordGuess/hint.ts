import type { Hint } from "../hint";
import { suggestWordGuess, type WordGuessAnalysis } from "./analysis";

export function guessHint(analysis: WordGuessAnalysis, guesses: readonly string[]): Hint {
  const { currentCandidates: words, candidateCount: count, bestStarter } = analysis;
  if (!count) return { prompt: "No candidates match the submitted feedback." };
  const seen = new Set(guesses.join(""));
  const scores = new Map<string, number>();
  for (const word of words) for (const letter of new Set(word)) {
    if (!seen.has(letter)) scores.set(letter, (scores.get(letter) ?? 0) + 1);
  }
  const split = [...scores].sort((a, b) => Math.abs(2*a[1]-count) - Math.abs(2*b[1]-count))[0];
  const guess = guesses.length ? suggestWordGuess(words) : bestStarter.guess;
  return {
    prompt: count === 1 ? "Only one word fits. Explain will show it." :
      count + " words fit. Look for a letter that separates the possibilities.",
    steps: count > 1 && split ? [split[0] + " appears in " + split[1] + " of those words. Try testing it."] : [],
    explanation: count === 1 ? "The remaining word is " + words[0] + "." :
      "Try " + guess + ". Its feedback can help distinguish the remaining words.",
  };
}
