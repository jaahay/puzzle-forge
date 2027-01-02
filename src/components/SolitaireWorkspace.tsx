import { useHintPanel } from "./Hints";
import { cardHint } from "../games/solitaire/hint";
import type { JSX } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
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
  const isPlaying = Boolean(solitairePuzzle && cardStacks && !isSolved);
  const boardRef = useRef<HTMLElement>(null);
  const gameplayRef = useRef<HTMLDivElement>(null);
  const focusAfterCompletion = useRef(false);

  // Record focus before the final move disables or removes its control.
  const recordPlayFocus = (event: JSX.TargetedMouseEvent<HTMLElement>) => {
    focusAfterCompletion.current = !isSolved && event.currentTarget.contains(document.activeElement);
  };

  useLayoutEffect(() => {
    const shouldRestore = focusAfterCompletion.current;
    focusAfterCompletion.current = false;
    if (!isSolved || !shouldRestore) return;
    const active = document.activeElement;
    if (!active || active === document.body || boardRef.current?.contains(active) || gameplayRef.current?.contains(active)) {
      gameplayRef.current?.focus({ preventScroll: true });
    }
  });
  const variation = solitairePuzzle?.solitaireVariation;
  const stockAction = cardStacks ? getSolitaireStockAction(cardStacks, {
    recycleCount: solitaireStats.recycleCount,
    variation,
  }) : "missing";
  const noLegalMoves = Boolean(cardStacks && !isSolved && (stockAction === "empty" || stockAction === "limit") &&
    !hasLegalSolitaireCardMove(cardStacks, variation));
  const hint = useHintPanel("klondike-solitaire", cardStacks, !isPlaying || isGenerating || noLegalMoves, () =>
    cardHint(cardStacks ?? [], variation, stockAction, selectedCard?.stackId));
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
    <div class="gameplay-primary-secondary-actions" aria-label="Solitaire controls">
      <button class="gameplay-primary-action" type="button" onClick={onAutoMoveToFoundations} title="Move all currently legal cards to foundations" aria-label="Auto-move to foundations" disabled={isGenerating}>Auto-move</button>
      {hint.control}
      <button class="gameplay-secondary-action" type="button" onClick={() => onReset()} disabled={isGenerating}>Reset</button>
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
      class={`puzzle-panel solitaire-board-panel${isPuzzleArriving ? " puzzle-arrival" : ""}`}
      aria-label="Generated puzzle preview"
      inert={isGenerating}
      ref={boardRef}
      onClickCapture={recordPlayFocus}
    >
      <CardPuzzlePreview
        highlights={hint.highlights}
        stacks={cardStacks}
        selectedCard={selectedCard}
        stockAction={stockAction}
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
      className={`solitaire-workspace${isPlaying ? " solitaire-playing" : ""}`}
      crown={crown}
      status={!isPlaying && !isGenerating && visibleStatus ? <p class="status-line" aria-live="polite">{visibleStatus}</p> : null}
      pendingReplacement={isGenerating && Boolean(solitairePuzzle && cardStacks)}
      board={board}
      gameplay={solitairePuzzle && cardStacks ? (
        <div class="gameplay-control-stack" role="group" aria-label="Solitaire gameplay controls" tabIndex={-1}
          ref={gameplayRef} onClickCapture={recordPlayFocus}>
          {actionControls}
          {isPlaying ? <p class="solitaire-feedback" role="status" aria-atomic="true">{!isGenerating ? visibleStatus : ""}</p> : null}
        </div>
      ) : null}
    />
  );
};
