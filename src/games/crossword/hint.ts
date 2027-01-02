import type { Hint } from "../hint";
import type { CrosswordBoard } from "./model";
import { activeCrosswordEntry, type CrosswordSelection } from "./interaction";

export async function crosswordHint(board: CrosswordBoard, letters: string, selection: CrosswordSelection): Promise<Hint> {
  const entry = activeCrosswordEntry(board, selection);
  if (!entry) return { prompt: "Select a clue to explore its crossings." };
  const name = entry.number + " " + entry.direction;
  const open = entry.cells.filter(i => letters[i] === ".");
  const crossings = board.entries.filter(e => e.direction !== entry.direction && e.cells.some(i => open.includes(i)));
  const blanks = (e: typeof entry) => e.cells.filter(i => letters[i] === ".").length;
  const cross = crossings.sort((a, b) => blanks(a) - blanks(b))[0];
  const result: Hint = cross ? {
    prompt: "Try " + cross.number + " " + cross.direction + " to help with " + name + ".",
    targets: [...cross.cells], moreTargets: cross.cells.filter(i => entry.cells.includes(i)),
    explanation: cross.clue + " It has " + blanks(cross) + " unfilled. Its crossing gives a letter of " + name + ".",
  } : { prompt: "Review the crossings of " + name + ".", targets: [...entry.cells] };
  try {
    const { loadLength } = await import("./bank");
    const word = entry.cells.map(i => board.solution[i]).join("");
    const record = (await loadLength(word.length)).find(r => r.answer === word);
    const alternative = record?.senses.find(s => s.clues.includes(entry.clue))?.clues.find(c => c !== entry.clue);
    if (alternative) {
      if (result.explanation) result.steps = [result.explanation];
      result.explanation = "Another clue for " + name + " — " + alternative;
      result.moreTargets = [...entry.cells];
    }
  } catch { /* The crossing remains available offline. */ }
  return result;
}
