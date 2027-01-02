import type { Hint } from "../hint";
import { generatePegStart } from "./generate";
import { findPegHint, legalPegJumps, togglePegJump } from "./rules";

export type PegRequest = { seed: string; position: bigint; selected?: number };
const place = (i: number) => "row " + (1 + Math.floor(i / 7)) + ", column " + (1 + i % 7);

export function pegHint({ seed, position, selected }: PegRequest): Hint {
  const start = generatePegStart(seed);
  const result = findPegHint(position, start.solution, start.position, 12000, selected);
  if (result.kind === "dead-end") return { prompt: "No route to one peg remains. Try undoing a jump." };
  if (result.kind === "unknown") return { prompt: "Search limit reached. A solution may still exist." };
  const { from, over, to } = result.jump;
  const next = togglePegJump(position, result.jump);
  const continuation = findPegHint(next, start.solution, start.position, 0);
  const setup = continuation.kind === "move" ? continuation.jump : undefined;
  const tactic = !setup ? "This clears the peg at " + place(over) + "." :
    setup.from === to ? "The landing peg can jump again." :
    setup.over === to ? "Another peg can now jump over the landing peg." :
    setup.to === from || setup.to === over ? "Emptying " + place(setup.to) + " opens a new landing spot." :
    "You can next clear a different area, starting at " + place(setup.from) + ".";
  return {
    technique: "verified continuation",
    prompt: "Consider the peg at " + place(from) + ".",
    targets: [from], moreTargets: [from, over, to],
    explanation: "Jump from " + place(from) + " to " + place(to) + ". " +
      (!legalPegJumps(next).length ? "That leaves one peg." : tactic + " This jump preserves a solution."),
  };
}
