import { HintPreference } from "./Hints";
import { puzzleIds } from "../app/sessionConstants";
import { getPuzzleDefinition } from "../catalog/puzzleCatalog";
import type { PuzzleId } from "../catalog/types";
import { sudokuVariationDescriptions } from "../games/sudoku/variation";
import { guideEntries } from "./puzzleGuide";

export const GuideDetails = ({ id }: { id: PuzzleId }) => (
  <>
    <h2>Controls</h2>
    <p>{guideEntries[id].controls}</p>
    <h2>Try this</h2>
    <p>{guideEntries[id].example}</p>
    {id === "sudoku" && (
      <>
        <h2>Other rulesets</h2>
        <p><strong>Diagonal</strong> · {sudokuVariationDescriptions.diagonal}</p>
        <p><strong>Zero Killer</strong> · {sudokuVariationDescriptions["zero-killer"]}</p>
      </>
    )}
  </>
);

const titles = (id: PuzzleId) => getPuzzleDefinition(id).title;
const alphabetical = [...puzzleIds].sort((a, b) => titles(a).localeCompare(titles(b), "en"));

export const GuideView = ({ puzzleId }: { puzzleId?: PuzzleId }) => (
  <section class="site-view guide-view" aria-labelledby="guide-title">
    {puzzleId ? (
      <>
        <a href="/guide">← All puzzles in the Guide</a>
        <h1 id="guide-title">{titles(puzzleId)}</h1>
        <p>{guideEntries[puzzleId].rules}</p>
        <HintPreference id={puzzleId} />
        <GuideDetails id={puzzleId} />
        <a href={"/" + puzzleId}>Play {titles(puzzleId)} →</a>
      </>
    ) : (
      <>
        <h1 id="guide-title">Guide</h1>
        <nav class="guide-index" aria-label="Puzzle guides">
          {alphabetical.map(id => <a key={id} href={"/guide/" + id}>{titles(id)}</a>)}
        </nav>
        <h2>At the board</h2>
        <p>Open the information button beside the puzzle name for Quick rules. Close it to pick up where you left off.</p>
        <p>Undo and Redo step through moves. Reset starts the same puzzle over. Zoom gives the puzzle more room on the page. Fullscreen uses the whole screen.</p>
        <h2>Getting unstuck</h2>
        <p>Available tools vary by puzzle. Check looks for mistakes. Turn on optional help in Quick rules or on a puzzle’s Guide page. Hint points out a possibility. Explain shows why. Only Reveal enters an answer.</p>
        <h2>Playing again</h2>
        <p>Choose settings under New for your next puzzle. Today uses the local date and those settings. A seed lets you repeat a puzzle with the same settings.</p>
        <p>Recent puzzles stay in this browser. To give someone the same starting puzzle, use Share and choose the puzzle link.</p>
      </>
    )}
  </section>
);
