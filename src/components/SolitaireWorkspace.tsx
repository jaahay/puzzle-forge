import { solvedTerminalState } from "../app/puzzleTerminalState";
import { isSolitaireSolved } from "../app/solitaireTerminal";
import { hasLegalSolitaireCardMove } from "../app/solitaireMoves";
import { getSolitaireStockAction } from "../app/solitaireStock";
import { CardPuzzlePreview } from "./CardPuzzlePreview";
import { CurrentPuzzleHeader, getPuzzleArrivalIdentity, usePuzzleArrival } from "./CurrentPuzzleIdentity";
import { PuzzleHistoryActions } from "./PuzzleHistoryActions";
import { PuzzleTerminalDock } from "./PuzzleTerminalDock";
import type { SolitaireWorkspaceProps } from "./PuzzleWorkspace.types";
import { PuzzleWorkspaceLayout } from "./PuzzleWorkspaceLayout";
import { SolitaireNewPuzzleControl } from "./SolitaireNewPuzzleControl";

export const SolitaireWorkspace = ({
  selectedPuzzleIsGeneratable,
  puzzle,
  nextPuzzleDraft,
  seedLoadInput,
  cardStacks,
  selectedCard,
  solitaireStats,
  statusMessage,
  isGenerating,
  onReset,
  onNextPuzzleDraftChange,
  onSeedLoadInputChange,
  onNewPuzzle,
  onToday,
  onLoadSeed,
  onAutoMoveToFoundations,
  onUndoSolitaire,
  onRedoSolitaire,
  canUndoSolitaire,
  canRedoSolitaire,
  canUndoSolitaireNow,
  canRedoSolitaireNow,
  onCardClick,
  onCardDoubleClick,
  onStackClick,
}: SolitaireWorkspaceProps) => {
  const solitairePuzzle = puzzle?.kind === "cards" && puzzle.puzzleId === "klondike-solitaire" ? puzzle : null;
  const puzzleArrivalIdentity = solitairePuzzle ? getPuzzleArrivalIdentity(solitairePuzzle) : null;
  const isPuzzleArriving = usePuzzleArrival(puzzleArrivalIdentity);
  const isSolved = isSolitaireSolved(cardStacks);
  const variation = solitairePuzzle?.solitaireVariation;
  const stockAction = cardStacks ? getSolitaireStockAction(cardStacks, {
    recycleCount: solitaireStats.recycleCount,
    variation,
  }) : "missing";
  const noLegalMoves = Boolean(cardStacks && !isSolved && (stockAction === "empty" || stockAction === "limit") &&
    !hasLegalSolitaireCardMove(cardStacks, variation));
  const visibleStatus = noLegalMoves
    ? "No legal moves remain. Undo, reset, or start a new deal."
    : statusMessage;
  const newPuzzleControl = solitairePuzzle ? (
    <SolitaireNewPuzzleControl
      currentSeed={solitairePuzzle.seed}
      variation={nextPuzzleDraft.solitaireVariation}
      seedLoadInput={seedLoadInput}
      disabled={isGenerating || !selectedPuzzleIsGeneratable}
      onVariationChange={(solitaireVariation) => onNextPuzzleDraftChange({ solitaireVariation })}
      onSeedLoadInputChange={onSeedLoadInputChange}
      onNewPuzzle={onNewPuzzle}
      onToday={onToday}
      onLoadSeed={onLoadSeed}
    />
  ) : null;
  const historyActions = solitairePuzzle ? (
    <PuzzleHistoryActions
      canUndo={canUndoSolitaire}
      canRedo={canRedoSolitaire}
      disabled={isGenerating}
      canUndoNow={canUndoSolitaireNow}
      canRedoNow={canRedoSolitaireNow}
      onUndo={onUndoSolitaire}
      onRedo={onRedoSolitaire}
    />
  ) : null;
  const crown = solitairePuzzle ? (
    <CurrentPuzzleHeader
      key={puzzleArrivalIdentity ?? undefined}
      puzzle={solitairePuzzle}
      historyControl={historyActions}
      newPuzzleControl={newPuzzleControl}
      isArriving={isPuzzleArriving}
    />
  ) : null;
  const actionControls = isSolved ? (
    <PuzzleTerminalDock
      state={solvedTerminalState}
      label={`Solved in ${solitaireStats.moveCount} ${solitaireStats.moveCount === 1 ? "move" : "moves"}`}
      ariaLabel="Klondike Solitaire solved"
      disabled={isGenerating}
      onReset={() => onReset()}
      onNextPuzzle={() => onNewPuzzle()}
    />
  ) : (
    <div class="solitaire-action-row" aria-label="Solitaire controls">
      <button type="button" onClick={onAutoMoveToFoundations} title="Move all currently legal cards to foundations" disabled={isGenerating}>Auto-move to foundations</button>
      <button type="button" onClick={() => onReset()} disabled={isGenerating}>Reset</button>
    </div>
  );

  const loadingBoard = (
    <section class="puzzle-panel puzzle-loading-panel" aria-live="polite" aria-label="Klondike Solitaire is generating">
      <div class="puzzle-loading-copy"><strong>Generating Klondike Solitaire</strong></div>
      <div class="puzzle-loading-grid" aria-hidden="true">{Array.from({ length: 12 }, (_, index) => <span key={index} />)}</div>
    </section>
  );

  const board = solitairePuzzle && cardStacks ? (
    <section
      key={puzzleArrivalIdentity ?? undefined}
      class={`puzzle-panel${isPuzzleArriving ? " puzzle-arrival" : ""}`}
      aria-label="Generated puzzle preview"
      inert={isGenerating}
    >
      <CardPuzzlePreview
        stacks={cardStacks}
        selectedCard={selectedCard}
        stockAction={stockAction}
        toolbar={isSolved ? undefined : actionControls}
        footer={isSolved ? actionControls : undefined}
        variation={solitairePuzzle.solitaireVariation}
        disabled={isSolved || isGenerating}
        onCardClick={onCardClick}
        onCardDoubleClick={onCardDoubleClick}
        onStackClick={onStackClick}
      />
    </section>
  ) : isGenerating ? loadingBoard : null;

  return (
    <PuzzleWorkspaceLayout
      className="solitaire-workspace"
      crown={crown}
      status={!isGenerating && visibleStatus ? <p class="status-line" aria-live="polite">{visibleStatus}</p> : null}
      pendingReplacement={isGenerating && Boolean(solitairePuzzle && cardStacks)}
      board={board}
    />
  );
};
