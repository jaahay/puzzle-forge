import type { GeneratedPuzzle, PuzzleId } from "../catalog/types";
import { normalizeSudokuVariation, sudokuVariationDescriptions, sudokuVariationLabels } from "../games/sudoku/variation";
import { solitaireDrawModeLabels, solitaireRedealLimitLabels, solitaireWasteModeLabels } from "../games/solitaire/variation";

type Entry = { rules: string; example: string; controls: string };

const latinRules = {
  futoshiki: "The narrow end of each inequality points to the smaller number.",
  calcudoku: "Combine the digits inside each thick outline using its operation to reach the target. Subtract or divide in either order. Turn on Notes to mark possibilities.",
};
const latinRule = (id: keyof typeof latinRules, width: number | string = "the grid width") =>
  "Use the digits from 1 to " + width + " once per row and column. " + latinRules[id];

export const guideEntries: Record<PuzzleId, Entry> = {
  sudoku: {
    rules: sudokuVariationDescriptions.classic,
    example: "If a row still needs 3 and 7, look down the columns of its two empty squares. A square with a 7 already in its column must take the 3.",
    controls: "Select a square and enter a digit with the keypad or keyboard. Use the arrows to move and Erase to clear your entry. Hint compares candidates in rows, columns, boxes and any active diagonal or cage constraints.",
  },
  futoshiki: {
    rules: latinRule("futoshiki"),
    example: "In a four-square row, a chain of three increasing squares can only begin with 1 or 2. Starting at 3 would leave just one larger digit.",
    controls: "Select a square and enter a digit. Use the arrows to move. Check highlights mistakes while you work. Hint follows inequality chains and checks which digits can still fit.",
  },
  calcudoku: {
    rules: latinRule("calcudoku"),
    example: "On a 4 × 4 board a two-cell cage marked 2÷ can hold 1 and 2 or 2 and 4. If neither cell can take 1, the pair must be 2 and 4.",
    controls: "Select a cell and enter digits using the keyboard or keypad. In Notes, enter a candidate again to remove it. With hints enabled, Hint can narrow candidates across cages, rows and columns. Select a square before opening Hint to reveal that square by its row and column.",
  },
  nonogram: {
    rules: "Fill the grid to match the runs along each row and column, in order. Leave at least one empty square between runs. Use Empty to cross out a square. Select the same mark again to clear it.",
    example: "A clue of 2 1 in five squares permits two filled squares, a gap, one filled square and one spare space. The second square must be filled wherever the spare space goes.",
    controls: "Use the crossings to narrow down where each run can go. A cross marks a known gap. Leave undecided squares blank. Hint finds overlaps and gaps that every placement of a line’s runs must share.",
  },
  "logic-grid": {
    rules: "Each event has one item from each category. Choose Match or Exclude, then select an intersection. Faint marks follow from your matches. Tick clues as you use them.",
    example: "If Jo brought the kite and the kite arrived on Monday, match Jo with Monday. The other days are ruled out for Jo, even if no clue names them.",
    controls: "Repeat a mark to clear it. Right-click excludes. Move with arrows, use M or X to mark and Delete to clear. Check tests your marks. Show inferred marks displays what follows from your entries. The puzzle finishes when your marks imply every match.",
  },
  slitherlink: {
    rules: "Join dots to draw one closed loop without branches or crossings. A number counts the loop edges around its square. Blank squares are unrestricted. Choose Line or Exclude and tap an edge. Repeat to clear.",
    example: "Exclude all four edges around a 0. If a 3 shares one of those edges, all three of its other edges must belong to the loop.",
    controls: "Right-click to exclude. Move with arrows, then use L for a line or X for an exclusion. Enter or Space applies your selected mode. Hints can connect clues, trace paths and explain why an edge would cause a contradiction. Only the loop is required to finish.",
  },
  minesweeper: {
    rules: "Reveal every safe square. Numbers count mines among the eight neighbours. Your first reveal and its neighbours are safe. Use Flag to mark a suspected mine. Revealing a mine ends the game.",
    example: "If a 2 touches exactly two covered squares and no flags, both squares are mines. Once you flag them, check the neighbouring numbers for safe openings.",
    controls: "Right-click toggles a flag. In Reveal mode, press an open number with enough flags to uncover its remaining neighbours. A wrong flag can cost the game. Arrows move, F flags and R reveals. The first reveal and seed together determine the field. Hint reasons from opened clues. It treats flags as unverified.",
  },
  "peg-solitaire": {
    rules: "Select a peg and jump over an adjacent peg into an empty hole two spaces away, horizontally or vertically. The jumped peg disappears. Leave one peg anywhere on the board.",
    example: "A lone peg in an arm of the board needs another peg nearby to escape. Before clearing the middle, look for a way to bring the outer pegs in.",
    controls: "Use the arrows to move focus and Enter or Space to select. With hints enabled, Hint highlights a peg. Explain shows a jump that keeps a solution possible. For the traditional opening, load the seed “classic”.",
  },
  "klondike-solitaire": {
    rules: "Build four foundations by suit from ace to king. On the table, stack cards in descending order, alternating red and black. Move a card or a run by selecting it and its destination. Only kings or runs headed by kings can fill empty columns.",
    example: "A red 6 can go on a black 7. If the 6 has a black 5 beneath it, move both together to expose the card above the 6.",
    controls: "Draw from the stock when you need more cards. Redealing turns the waste back into stock. Double-tap a card to send it to its foundation when legal. Auto-move sends every legal card, including newly exposed ones. Undo can reverse the batch before completion. Hint suggests a legal move using face-up cards. It cannot guarantee a win.",
  },
  crossword: {
    rules: "Fill each answer from its numbered square, one letter per square. Crossing answers share a letter. Select a clue to begin. Select the active square again or press Space to change direction.",
    example: "Try a short answer you know. Each letter you place gives you a starting point for a crossing clue. A question mark may signal wordplay.",
    controls: "Enter advances a clue and Shift+Enter goes back. Arrows along the answer move within it. A perpendicular arrow switches direction. Typing in a blank skips filled squares, while replacing a letter advances one square. Hint points to a crossing or another wording of the clue when available. Reveal letter writes to the selected square.",
  },
  "word-search": {
    rules: "Find every listed word in a straight line. Drag from one end to the other or select the two endpoints. Words may share letters.",
    example: "For a word like QUARTZ, start by looking for Z. Check its neighbours for T, then keep following the same line.",
    controls: "Move with arrows and use Enter or Space for the endpoints. Escape cancels a selection. Easy uses right and down. Medium adds left, up and both downward diagonals. Hard and Expert allow all eight directions. Hint narrows the search to a region, then a direction and a starting square.",
  },
  "word-guess": {
    rules: "Enter a word and press Submit. Green means the right letter in the right place. Yellow means it belongs elsewhere. A grey tile means no unmatched copy of that letter remains.",
    example: "With PLANT as the answer, ALARM gets a green A in third place. The first A is grey because the only A is already matched. The L is green too.",
    controls: "Enter submits and Backspace removes a letter. Require consistent guesses limits guesses to words that fit all previous feedback. Hint suggests a letter to test or a guess. Analysis shows how each guess narrowed the word list.",
  },
  jigsaw: {
    rules: "Drag pieces together to rebuild the picture. Matching edges join and move as a group. Pinch or use the wheel to zoom. Drag empty space to pan.",
    example: "Look for a line that continues across several pieces, such as a horizon. Build that section away from the frame, then move it into place as a group.",
    controls: "Focus the board and press P to select the nearest loose piece. Use [ and ] to cycle groups. Arrows move the selection, Shift moves farther and Escape releases it. With nothing selected, arrows pan. Use Hint in Tools to find matching pieces. Select a group with the keyboard to start there.",
  },
  "tile-swap": {
    rules: "Restore the picture. Choose one tile, then another, to exchange their positions.",
    example: "Find a distinctive corner in the reference picture. Swap that tile into its corner, then follow the picture along one edge.",
    controls: "Use the reference to compare details. Tiles can trade places across the entire board. Undo reverses a swap. Hint suggests an exchange that puts at least one tile in place.",
  },
  "sliding-puzzle": {
    rules: "Restore the picture by sliding tiles into the gap. Choose any tile in the empty space's row or column. The tiles between it and the gap slide together.",
    example: "To move a tile up, first bring the gap above it. Slide the tile up, then move the gap around the tile to prepare the next step.",
    controls: "Compare with the reference picture. Work across one row at a time, leaving room to manoeuvre the last two tiles together. Hint identifies a group to position and the first slide towards it.",
  },
};

export function quickRules(id: PuzzleId, puzzle?: GeneratedPuzzle) {
  const base = guideEntries[id].rules;
  if (!puzzle || puzzle.puzzleId !== id) return base;
  if (id === "sudoku") {
    const v = normalizeSudokuVariation(puzzle.sudokuVariation);
    return sudokuVariationLabels[v] + " · " + sudokuVariationDescriptions[v];
  }
  if (id === "calcudoku" || id === "futoshiki") return latinRule(id, puzzle.width);
  if (id === "word-guess") return puzzle.width + " letters · " + puzzle.height + " guesses. " + base;
  if (puzzle.kind === "cards") {
    const v = puzzle.solitaireVariation;
    return base + " " + [solitaireDrawModeLabels[v.drawMode], solitaireRedealLimitLabels[String(v.redeals)], solitaireWasteModeLabels[v.wasteMode]].join(" · ");
  }
  if (puzzle.kind === "word-search") {
    if (puzzle.difficulty === "Easy") return base + " Look right and down.";
    if (puzzle.difficulty === "Medium") return base + " Search rows and columns both ways, and diagonals downward.";
    return base + " Search in all eight directions.";
  }
  if (puzzle.kind === "tiles" && puzzle.puzzleId === "jigsaw") {
    return base + (puzzle.tiles.some(t => t.edges.some(e => e.boundary && e.contour)) ? " Outer edges can curve too." : "")
      + (puzzle.tiles.some(t => t.specialShape) ? " Look for unusually shaped pieces." : "");
  }
  return base;
}
