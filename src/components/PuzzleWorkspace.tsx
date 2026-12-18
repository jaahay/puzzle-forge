import { LogicGridWorkspace } from "./LogicGridWorkspace";
import { SlitherlinkWorkspace } from "./SlitherlinkWorkspace";
import { MinesweeperWorkspace } from "./MinesweeperWorkspace";
import { PegSolitaireWorkspace } from "./PegSolitaireWorkspace";
import { CrosswordWorkspace } from "./CrosswordWorkspace";
import { WordSearchWorkspace } from "./WordSearchWorkspace";
import type { PuzzleId } from "../catalog/types";
import { GridPuzzleWorkspace } from "./GridPuzzleWorkspace";
import { ImageTilePuzzleWorkspace } from "./ImageTilePuzzleWorkspace";
import { JigsawWorkspace } from "./JigsawWorkspace";
import type { PuzzleWorkspaceProps } from "./PuzzleWorkspace.types";
import { SolitaireWorkspace } from "./SolitaireWorkspace";
import { SudokuWorkspace } from "./SudokuWorkspace";

export type { PuzzleWorkspaceProps } from "./PuzzleWorkspace.types";

const unreachablePuzzleId = (puzzleId: never): never => {
  throw new Error(`No workspace registered for puzzle type: ${String(puzzleId)}`);
};

export const PuzzleWorkspace = ({ core, prospective, grid, solitaire, jigsaw }: PuzzleWorkspaceProps) => {
  const puzzleId: PuzzleId = core.selectedDefinition.id;

  switch (puzzleId) {
    case "sudoku":
      return <SudokuWorkspace {...core} {...prospective} {...grid} />;
    case "klondike-solitaire":
      return <SolitaireWorkspace {...core} {...prospective} {...solitaire} />;
    case "jigsaw":
      return <JigsawWorkspace {...core} {...prospective} {...jigsaw} />;
    case "tile-swap":
    case "sliding-puzzle":
      return <ImageTilePuzzleWorkspace {...core} {...prospective} />;
    case "crossword":
      return <CrosswordWorkspace {...core} {...prospective} />;
    case "word-search":
      return <WordSearchWorkspace {...core} {...prospective} />;
    case "peg-solitaire":
      return <PegSolitaireWorkspace {...core} {...prospective} {...grid} />;
    case "minesweeper":
      return <MinesweeperWorkspace {...core} {...prospective} {...grid} />;
    case "slitherlink":
      return <SlitherlinkWorkspace {...core} {...prospective} {...grid} />;
    case "logic-grid":
      return <LogicGridWorkspace {...core} {...prospective} {...grid} />;
    case "nonogram":
    case "word-guess":
    case "futoshiki":
    case "calcudoku":
      return <GridPuzzleWorkspace {...core} {...prospective} {...grid} />;
    default:
      return unreachablePuzzleId(puzzleId);
  }
};


