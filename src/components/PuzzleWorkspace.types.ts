import type { CrosswordHistoryAction, CrosswordProgress } from "../games/crossword/progress";
import type { WordSearchProgress } from "../games/wordSearch/progress";
import type { GenerationSettings, NextPuzzleDraft } from "../app/generationSettings";
import type { WorkspaceProgressReport } from "../app/abandonmentPolicy";
import type { SolitaireStats } from "../app/session";
import type { CardStack, GeneratedPuzzle, PuzzleCell, PuzzleDefinition } from "../catalog/types";
import type { CardSelection } from "../interactions/cardRules";
import type { GridCheckFeedbackTone } from "../interactions/gridChecking";
import type { GridCellSelection } from "../interactions/gridRules";
import type { JigsawActionRuntime } from "../games/jigsaw/history";
import type { ImageTileActionRuntime } from "../games/imageTiles/history";

export type { GenerationSettings, NextPuzzleDraft } from "../app/generationSettings";

export type CoreWorkspaceProps = {
  crosswordProgress?: CrosswordProgress | null;
  onCrosswordProgressChange?: (puzzleInstanceId: string, progress: CrosswordProgress) => boolean;
  canMoveCrosswordHistoryNow?: (puzzleInstanceId: string, action: CrosswordHistoryAction) => boolean;
  onCrosswordHistory?: (puzzleInstanceId: string, action: CrosswordHistoryAction) => boolean;
  wordSearchProgress?: WordSearchProgress | null;
  onWordSearchSelection?: (puzzleInstanceId: string, start: number, end: number) => boolean;
  imageTileRuntime?: ImageTileActionRuntime | null;
  onImageTileRuntimeChange?: (puzzleInstanceId: string, runtime: ImageTileActionRuntime) => void;
  selectedDefinition: PuzzleDefinition;
  selectedPuzzleIsGeneratable: boolean;
  seed: string;
  puzzle: GeneratedPuzzle | null;
  statusMessage: string;
  onStatusMessageChange: (message: string) => void;
  isGenerating: boolean;
  onReset: (afterReset?: () => void) => void;
  onRuntimeProgressChange: (puzzleInstanceId: string, report: WorkspaceProgressReport) => void;
};

export type ProspectiveGenerationProps = {
  nextPuzzleDraft: NextPuzzleDraft;
  seedLoadInput: string;
  onNextPuzzleDraftChange: (settings: GenerationSettings) => void;
  onSeedLoadInputChange: (seed: string) => void;
  onNewPuzzle: (afterStart?: () => void) => void;
  onToday: (afterStart?: () => void) => void;
  onLoadSeed: (afterStart?: () => void) => void;
};

export type GridInteractionProps = {
  checkedClues?: number[];
  onCheckedCluesChange?: (indices: number[]) => void;
  gridCells: PuzzleCell[] | null;
  selectedGridCell: GridCellSelection | null;
  gridCheckFeedbackTone: GridCheckFeedbackTone | null;
  canUndoGrid: boolean;
  canRedoGrid: boolean;
  canUndoGridNow: () => boolean;
  canRedoGridNow: () => boolean;
  onUndoGrid: () => void;
  onRedoGrid: () => void;
  onCommitGridHistory: () => void;
  onCheck: () => void;
  onClearGridSelection: () => void;
  onCellClick: (cell: PuzzleCell) => void;
  onCellInput: (cell: PuzzleCell, value: string) => void;
};

export type JigsawInteractionProps = {
  jigsawRuntime: JigsawActionRuntime | null;
  onJigsawRuntimeChange: (puzzleInstanceId: string, runtime: JigsawActionRuntime) => void;
};

export type SolitaireInteractionProps = {
  cardStacks: CardStack[] | null;
  selectedCard: CardSelection | null;
  solitaireStats: SolitaireStats;
  onAutoMoveToFoundations: () => void;
  onUndoSolitaire: () => void;
  onRedoSolitaire: () => void;
  canUndoSolitaire: boolean;
  canRedoSolitaire: boolean;
  canUndoSolitaireNow: () => boolean;
  canRedoSolitaireNow: () => boolean;
  onCardClick: (stack: CardStack, cardIndex: number) => void;
  onCardDoubleClick: (stack: CardStack, cardIndex: number) => void;
  onStackClick: (stack: CardStack) => void;
};

export type SudokuWorkspaceProps = CoreWorkspaceProps & ProspectiveGenerationProps & GridInteractionProps;
export type GridPuzzleWorkspaceProps = CoreWorkspaceProps & ProspectiveGenerationProps & GridInteractionProps;
export type SolitaireWorkspaceProps = CoreWorkspaceProps & ProspectiveGenerationProps & SolitaireInteractionProps;
export type JigsawWorkspaceProps = CoreWorkspaceProps & ProspectiveGenerationProps & JigsawInteractionProps;
export type ImageWorkspaceProps = CoreWorkspaceProps & ProspectiveGenerationProps;

export type PuzzleWorkspaceProps = {
  core: CoreWorkspaceProps;
  prospective: ProspectiveGenerationProps;
  grid: GridInteractionProps;
  solitaire: SolitaireInteractionProps;
  jigsaw: JigsawInteractionProps;
};
