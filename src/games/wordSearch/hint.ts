import type { Hint } from "../hint";
import type { WordSearchBoard } from "./model";

export function searchHint(board: WordSearchBoard, found: readonly string[]): Hint {
  const target = board.targets.find(t => !found.includes(t.word));
  if (!target) return { prompt: "All words found." };
  const { start, end, word } = target;
  const n = board.size;
  const r = Math.floor(start / n), c = start % n;
  const top = r < n / 2, left = c < n / 2;
  const region = (top ? "upper" : "lower") + (left ? " left" : " right");
  const dy = Math.sign(Math.floor(end / n) - r), dx = Math.sign(end % n - c);
  const direction = [dy < 0 ? "up" : dy ? "down" : "", dx < 0 ? "left" : dx ? "right" : ""].filter(Boolean).join(" and ");
  return {
    prompt: "Look for the start of " + word + " in the " + region + " quarter.",
    steps: ["Read " + direction + " from the first " + word[0] + " of " + word + "."],
    explanation: "Start at row " + (r + 1) + ", column " + (c + 1) + " and read " + direction + ".",
    moreTargets: [start],
  };
}
