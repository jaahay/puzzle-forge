import type { LogicScenario } from "../games/logicGrid/model";
import type { ArithmeticCage } from "../games/calcudoku/rules";
import type { CrosswordBoard } from "../games/crossword/model";
import type { WordSearchBoard } from "../games/wordSearch/model";
import type { WordSearchTheme } from "../games/wordSearch/themes";

export type PuzzleId =
  | "sudoku"
  | "nonogram"
  | "word-guess"
  | "word-search"
  | "crossword"
  | "logic-grid"
  | "klondike-solitaire"
  | "peg-solitaire"
  | "futoshiki"
  | "calcudoku"
  | "minesweeper"
  | "jigsaw"
  | "tile-swap"
  | "sliding-puzzle"
  | "slitherlink";

export type ImageTilePuzzleId = "tile-swap" | "sliding-puzzle";
export type ImageBackedPuzzleId = "jigsaw" | ImageTilePuzzleId;

export type PuzzleStatus = "playable" | "prototype" | "planned";

export type PuzzleCategory = "numbers" | "logic" | "word" | "grid" | "cards";

export type PuzzleDifficulty = "Easy" | "Medium" | "Hard" | "Expert";
export type SudokuVariation = "classic" | "diagonal" | "zero-killer";

export type PuzzleDefinition = {
  id: PuzzleId;
  title: string;
  tagline: string;
  description: string;
  category: PuzzleCategory;
  status: PuzzleStatus;
  tags: string[];
  defaultWidth: number;
  defaultHeight: number;
  minWidth: number;
  maxWidth: number;
  minHeight: number;
  maxHeight: number;
};

export type PuzzleCellTone = "given" | "empty" | "accent" | "answer" | "hint" | "disabled";

export type PuzzleCell = {
  row: number;
  column: number;
  value: string;
  locked: boolean;
  tone: PuzzleCellTone;
  ariaLabel?: string;
  candidates?: string;
};

export type GridPuzzleClues = {
  rows?: number[][];
  columns?: number[][];
};

export type GridPuzzleCage = {
  id: string;
  cells: Array<{ row: number; column: number }>;
  sum: number;
};

export type GridPuzzleInequality = {
  lesser: { row: number; column: number };
  greater: { row: number; column: number };
};

export type CardSuit = "clubs" | "diamonds" | "hearts" | "spades";

export type CardRank =
  | "ace"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "10"
  | "jack"
  | "queen"
  | "king";

export type CardColor = "red" | "black";

export type PlayingCard = {
  suit: CardSuit;
  rank: CardRank;
  code: string;
  color: CardColor;
  label: string;
  faceUp: boolean;
};

export type CardStackRole = "stock" | "waste" | "foundation" | "tableau";

export type CardStack = {
  id: string;
  title: string;
  role: CardStackRole;
  cards: PlayingCard[];
  faceDownCount?: number;
};

export type SolitaireDrawMode = "draw-1" | "draw-3";
export type SolitaireRedealLimit = "unlimited" | 3 | 1 | 0;
export type SolitaireWasteMode = "standard" | "relaxed";

export type SolitaireVariation = {
  drawMode: SolitaireDrawMode;
  redeals: SolitaireRedealLimit;
  wasteMode: SolitaireWasteMode;
  knownSolvable: boolean;
};

export type PuzzleVariationSettings = {
  wordSearchTheme?: WordSearchTheme;
  sudokuVariation?: SudokuVariation;
  solitaireVariation?: SolitaireVariation;
  imageId?: string;
  jigsawCutStyle?: JigsawCutStyle;
  jigsawBoundaryMode?: JigsawBoundaryMode;
  jigsawSpecialPiecesMode?: JigsawSpecialPiecesMode;
};

export type GeneratedTilePuzzleAsset = {
  id: string;
  title: string;
  kind: "generated";
  palette: string[];
};

export type PuzzleImageAsset = {
  kind: "image";
  id: string;
  title: string;
  alt: string;
  orientation: "landscape" | "portrait" | "square";
  intrinsicWidth: number;
  intrinsicHeight: number;
  eligiblePuzzleIds?: readonly ImageBackedPuzzleId[];
  files: {
    puzzle: string;
    preview: string;
    thumbnail: string;
  };
  credit: {
    text: string;
    sourceName: string;
    sourceRecordUrl?: string;
  };
};

export type JigsawImageAsset = PuzzleImageAsset;
export type TilePuzzleAsset = GeneratedTilePuzzleAsset | PuzzleImageAsset;

export type JigsawEdgeSide = "top" | "right" | "bottom" | "left";
export type JigsawEdgePolarity = "flat" | "tab" | "blank";
export type JigsawCutStyle = "classic" | "flowing" | "geometric" | "intricate" | "eclectic";
export type JigsawBoundaryMode = "flat" | "contoured";
export type JigsawSpecialPiecesMode = "off" | "rare" | "always";
export type JigsawBaselineGrammarId =
  | "straight"
  | "bow"
  | "inflection"
  | "angled-course"
  | "dogleg"
  | "wave"
  | "stepped-course";
export type JigsawBaselineSpanCourseId =
  | "separated-bows"
  | "opposed-pair"
  | "primary-secondary"
  | "inflection-rest-bow";
export type JigsawBaselineReversalCourseId =
  | "same-side-hairpin"
  | "opposed-hairpin"
  | "counter-hook";
export type JigsawBaselineCourseId =
  | JigsawBaselineGrammarId
  | JigsawBaselineSpanCourseId
  | JigsawBaselineReversalCourseId;
export type JigsawConnectorGrammarId =
  | "classic-bulb"
  | "necked-head"
  | "multi-lobe"
  | "scoop"
  | "serpentine"
  | "terrace"
  | "zigzag"
  | "stacked-lock"
  | "compound-lock"
  | "opposed-dual-lock"
  | "notched-head";
export type JigsawEdgeProfileId =
  | JigsawConnectorGrammarId
  | "connectorless-wave";

type JigsawPieceEdgeBase = {
  edgeId: string;
  side: JigsawEdgeSide;
};

export type JigsawBoundaryContour = {
  baselineGrammarId: JigsawBaselineGrammarId;
  seedOffset: number;
};

export type JigsawBoundaryEdge = JigsawPieceEdgeBase & {
  boundary: true;
  neighborPieceId: null;
  neighborEdgeId: null;
  profileId: null;
  polarity: "flat";
  seedOffset: 0;
  contour?: JigsawBoundaryContour;
};

export type JigsawMedallionRadialEdgeGeometry = {
  kind: "medallion-radial";
  start: number;
  end: number;
};

export type JigsawCapsuleRadialEdgeGeometry = {
  kind: "capsule-radial";
  start: number;
  end: number;
};

export type JigsawRemovedEdgeGeometry = {
  kind: "removed";
};

export type JigsawInteriorEdgeSpecialGeometry =
  | JigsawMedallionRadialEdgeGeometry
  | JigsawCapsuleRadialEdgeGeometry
  | JigsawRemovedEdgeGeometry;

export type JigsawInteriorEdge = JigsawPieceEdgeBase & {
  boundary: false;
  neighborPieceId: string;
  neighborEdgeId: string;
  profileId: JigsawEdgeProfileId;
  polarity: Exclude<JigsawEdgePolarity, "flat">;
  seedOffset: number;
  specialGeometry?: JigsawInteriorEdgeSpecialGeometry;
};

export type JigsawPieceEdge = JigsawBoundaryEdge | JigsawInteriorEdge;

export type JigsawMedallionSocketCorner =
  | "top-left"
  | "top-right"
  | "bottom-right"
  | "bottom-left";

export type JigsawMedallionPieceShape = {
  kind: "medallion";
  centerRow: number;
  centerColumn: number;
  radiusX: number;
  radiusY: number;
  socketPieceIds: readonly [string, string, string, string];
};

export type JigsawMedallionSocketShape = {
  kind: "medallion-socket";
  medallionPieceId: string;
  corner: JigsawMedallionSocketCorner;
  radiusX: number;
  radiusY: number;
};

export type JigsawCapsuleOrientation = "horizontal" | "vertical";

export type JigsawCapsuleSocketRole =
  | "north-west"
  | "north"
  | "north-east"
  | "east"
  | "south-east"
  | "south"
  | "south-west"
  | "west";

export type JigsawCapsulePieceShape = {
  kind: "capsule";
  orientation: JigsawCapsuleOrientation;
  anchorRow: number;
  anchorColumn: number;
  radiusX: number;
  radiusY: number;
  socketPieceIds: readonly [string, string, string, string, string, string];
};

export type JigsawCapsuleSocketShape = {
  kind: "capsule-socket";
  capsulePieceId: string;
  orientation: JigsawCapsuleOrientation;
  role: JigsawCapsuleSocketRole;
  radiusX: number;
  radiusY: number;
};

export type JigsawPieceSpecialShape =
  | JigsawMedallionPieceShape
  | JigsawMedallionSocketShape
  | JigsawCapsulePieceShape
  | JigsawCapsuleSocketShape;

export type JigsawEdgeModel = {
  cutStyle: JigsawCutStyle;
  baselineCourseIds: readonly JigsawBaselineCourseId[];
};

export type TilePuzzlePiece = {
  id: string;
  currentIndex: number;
  solvedIndex: number;
  row: number;
  column: number;
};

export type JigsawPiece = TilePuzzlePiece & {
  edges: JigsawPieceEdge[];
  specialShape?: JigsawPieceSpecialShape;
};

type BaseGeneratedPuzzle = {
  id: string;
  puzzleId: PuzzleId;
  title: string;
  seed: string;
  width: number;
  height: number;
  checksum: string;
  createdAt: string;
  difficulty?: PuzzleDifficulty;
  uniqueSolution?: boolean;
  sudokuVariation?: SudokuVariation;
};

export type GridGeneratedPuzzle = BaseGeneratedPuzzle & {
  kind: "grid";
  cells: PuzzleCell[];
  answerKey?: string[];
  clues?: GridPuzzleClues;
  cages?: GridPuzzleCage[];
  inequalities?: GridPuzzleInequality[];
  arithmeticCages?: ArithmeticCage[];
  logicScenario?: LogicScenario;
  slitherlinkClues?: (number | null)[];
};

export type CardGeneratedPuzzle = BaseGeneratedPuzzle & {
  kind: "cards";
  stacks: CardStack[];
  solitaireVariation: SolitaireVariation;
};

export type TileGeneratedPuzzle = BaseGeneratedPuzzle & {
  kind: "tiles";
  tiles: TilePuzzlePiece[];
  asset: TilePuzzleAsset;
};

export type JigsawGeneratedPuzzle = Omit<TileGeneratedPuzzle, "puzzleId" | "tiles" | "asset"> & {
  puzzleId: "jigsaw";
  tiles: JigsawPiece[];
  asset: PuzzleImageAsset;
  edgeModel: JigsawEdgeModel;
  specialPiecesMode: JigsawSpecialPiecesMode;
};

export type TileSwapGeneratedPuzzle = Omit<TileGeneratedPuzzle, "puzzleId" | "asset"> & {
  puzzleId: "tile-swap";
  asset: PuzzleImageAsset;
};

export type SlidingPuzzleGeneratedPuzzle = Omit<TileGeneratedPuzzle, "puzzleId" | "asset"> & {
  puzzleId: "sliding-puzzle";
  asset: PuzzleImageAsset;
  emptyIndex: number;
};

export type ImageTileGeneratedPuzzle = TileSwapGeneratedPuzzle | SlidingPuzzleGeneratedPuzzle;

export type WordSearchGeneratedPuzzle = BaseGeneratedPuzzle & WordSearchBoard & {
  kind: "word-search";
  puzzleId: "word-search";
};

export type CrosswordGeneratedPuzzle = BaseGeneratedPuzzle & CrosswordBoard & {
  kind: "crossword";
  puzzleId: "crossword";
};

export type GeneratedPuzzle =
  | CrosswordGeneratedPuzzle
  | WordSearchGeneratedPuzzle
  | GridGeneratedPuzzle
  | CardGeneratedPuzzle
  | JigsawGeneratedPuzzle
  | ImageTileGeneratedPuzzle;

export type PuzzleGenerationParams = {
  puzzleId: PuzzleId;
  seed: string;
  width: number;
  height: number;
  difficulty?: PuzzleDifficulty;
  requireUniqueSolution?: boolean;
} & PuzzleVariationSettings;

export type PuzzleGenerationRequest = {
  requestId: string;
} & PuzzleGenerationParams;

export type PuzzleGenerationWorkerRequest = PuzzleGenerationRequest & {
  wordGuessAnswers?: readonly string[];
};

export type PuzzleGenerationResponse =
  | {
      requestId: string;
      puzzle: GeneratedPuzzle;
    }
  | {
      requestId: string;
      error: string;
    };

export type GridPuzzleGenerator = (params: PuzzleGenerationParams) => GridGeneratedPuzzle;
export type CardPuzzleGenerator = (params: PuzzleGenerationParams) => CardGeneratedPuzzle;
export type JigsawPuzzleGenerator = (params: PuzzleGenerationParams) => JigsawGeneratedPuzzle;
export type TileSwapPuzzleGenerator = (params: PuzzleGenerationParams) => TileSwapGeneratedPuzzle;
export type SlidingPuzzleGenerator = (params: PuzzleGenerationParams) => SlidingPuzzleGeneratedPuzzle;
export type TilePuzzleGenerator = (params: PuzzleGenerationParams) => JigsawGeneratedPuzzle | ImageTileGeneratedPuzzle;

export type PuzzleGenerator = GridPuzzleGenerator | CardPuzzleGenerator | TilePuzzleGenerator | ((params: PuzzleGenerationParams) => WordSearchGeneratedPuzzle);

