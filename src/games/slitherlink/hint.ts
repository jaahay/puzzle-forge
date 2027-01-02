import type { Hint } from "../hint";
import type { Topology } from "./rules";

export function loopHint(topology: Topology, width: number, clues: readonly (number | null)[], marks: string[]): Hint {
  const inspect = (edges: number[], place: string, clue?: number) => {
    const lines = edges.filter(i => marks[i] === "line").length;
    const free = edges.filter(i => !marks[i]);
    const counts = clue === undefined ? [0, 2] : [clue];
    const possible = counts.filter(n => lines <= n && n <= lines + free.length);
    if (!possible.length) return { prompt: "Check the marks around " + place + ". They conflict.", targets: edges };
    if (!free.length || possible.length !== 1) return;
    const needed = possible[0] - lines;
    if (needed !== 0 && needed !== free.length) return;
    const rule = clue === undefined ? "A dot touches zero or two lines." : "This clue needs exactly " + clue + " lines.";
    return {
      prompt: "Count the drawn and undecided edges around " + place + ".",
      explanation: rule + " You have " + lines + " drawn and " + free.length + " undecided. " +
        (needed ? "Draw the remaining undecided edges." : "Exclude the remaining undecided edges."),
      targets: edges, moreTargets: free,
    };
  };
  let best: ReturnType<typeof inspect>;
  for (const [groups, stride, label] of [
    [topology.faces, width, "clue"], [topology.vertices, width + 1, "dot"],
  ] as const) {
    for (const [i, edges] of groups.entries()) {
      const clue = label === "clue" ? clues[i] : undefined;
      if (label === "clue" && clue == null) continue;
      const place = label + " at row " + (1 + Math.floor(i / stride)) + ", column " + (1 + i % stride);
      const step = inspect(edges, place, clue ?? undefined);
      if (step && !step.explanation) return step;
      best ??= step;
    }
  }
  return best ?? { prompt: "No forced edge found by counting around clues and dots." };
}
