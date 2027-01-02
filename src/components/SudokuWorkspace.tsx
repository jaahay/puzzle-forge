import { useHintPanel, useRecentMove } from "./Hints";
import { numberHint } from "../games/numberHint";
import { useEffect, useRef, useState } from "preact/hooks";
import type { PuzzleCell } from "../catalog/types";
import { isGridAnswerCompleteAndCorrect } from "../interactions/gridChecking";
import { CurrentPuzzleHeader, getPuzzleArrivalIdentity, usePuzzleArrival } from "./CurrentPuzzleIdentity";
import { GridPuzzlePreview } from "./GridPuzzlePreview";
import { getNumericGridDigits, NumericGridDigitPad, useNumericGridInput } from "./NumericGridInput";
import { PuzzleHistoryActions } from "./PuzzleHistoryActions";
import { PuzzleShareButton } from "./PuzzleShare";
import type { SudokuWorkspaceProps } from "./PuzzleWorkspace.types";
import { PuzzleWorkspaceLayout } from "./PuzzleWorkspaceLayout";
import { SudokuNewPuzzleControl } from "./SudokuNewPuzzleControl";
import { usePuzzleCompletionPresentation } from "./usePuzzleCompletionPresentation";

const SUDOKU_CHECK_RENEWAL_MS = 150;

export const SudokuWorkspace = ({
  selectedPuzzleIsGeneratable,
  puzzle,
  nextPuzzleDraft,
  seedLoadInput,
  gridCells,
  selectedGridCell,
  gridCheckFeedbackTone,
  statusMessage,
  isGenerating,
  canUndoGrid,
  canRedoGrid,
  onUndoGrid,
  onRedoGrid,
  onReset,
  onCheck,
  onNextPuzzleDraftChange,
  onSeedLoadInputChange,
  onNewPuzzle,
  onToday,
  onLoadSeed,
  onCellClick,
  onClearGridSelection,
  onCellInput,
}: SudokuWorkspaceProps) => {
  const sudokuPuzzle = puzzle?.kind === "grid" && puzzle.puzzleId === "sudoku" ? puzzle : null;
  const isSolved = Boolean(sudokuPuzzle && gridCells && isGridAnswerCompleteAndCorrect(sudokuPuzzle, gridCells));
  const completion = usePuzzleCompletionPresentation({
    enabled: Boolean(sudokuPuzzle && gridCells),
    identity: sudokuPuzzle
      ? `${sudokuPuzzle.puzzleId}:${sudokuPuzzle.seed}:${sudokuPuzzle.sudokuVariation ?? ""}:${sudokuPuzzle.width}:${sudokuPuzzle.height}`
      : "sudoku:pending",
    solved: isSolved,
    trackedKeys: sudokuPuzzle ? [...getNumericGridDigits(sudokuPuzzle.width), "Enter", " "] : [],
  });
  const isPresentationCompleted = isSolved && completion.phase === "completed";
  const puzzleArrivalIdentity = sudokuPuzzle ? getPuzzleArrivalIdentity(sudokuPuzzle) : null;
  const isPuzzleArriving = usePuzzleArrival(puzzleArrivalIdentity);
  const completionStageRef = useRef<HTMLDivElement>(null);
  const activeGameplayRef = useRef<HTMLDivElement>(null);
  const activeGameplayHadFocusRef = useRef(false);
  const validationRenewalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [validationPresentationKey, setValidationPresentationKey] = useState(0);
  const [validationIsRenewing, setValidationIsRenewing] = useState(false);

  const clearValidationRenewal = () => {
    if (validationRenewalTimerRef.current !== null) {
      clearTimeout(validationRenewalTimerRef.current);
      validationRenewalTimerRef.current = null;
    }
    setValidationIsRenewing(false);
  };

  const handleCellInput = (cell: PuzzleCell, value: string) => {
    if (isGenerating) return;
    clearValidationRenewal();
    completion.recordCausativeInput();
    onCellInput(cell, value);
  };

  const handleCheck = () => {
    if (isGenerating) return;
    if (validationRenewalTimerRef.current !== null) {
      clearTimeout(validationRenewalTimerRef.current);
      validationRenewalTimerRef.current = null;
    }

    if (gridCheckFeedbackTone) {
      // Renew a partially faded message with a short, quiet return to full
      // opacity before restarting its normal presentation.
      setValidationIsRenewing(true);
      validationRenewalTimerRef.current = setTimeout(() => {
        setValidationIsRenewing(false);
        setValidationPresentationKey((current) => current + 1);
        validationRenewalTimerRef.current = null;
      }, SUDOKU_CHECK_RENEWAL_MS);
    } else {
      setValidationIsRenewing(false);
      setValidationPresentationKey((current) => current + 1);
    }

    completion.recordCausativeInput();
    onCheck();
  };

  const numericInput = useNumericGridInput({
    enabled: Boolean(sudokuPuzzle && !isSolved && !isGenerating),
    puzzleIdentity: sudokuPuzzle
      ? `${sudokuPuzzle.puzzleId}:${sudokuPuzzle.seed}:${sudokuPuzzle.sudokuVariation ?? ""}:${sudokuPuzzle.width}:${sudokuPuzzle.height}`
      : "sudoku:pending",
    digitCount: sudokuPuzzle?.width ?? 0,
    cells: gridCells ?? [],
    selectedGridCell: isSolved ? null : selectedGridCell,
    onCellClick,
    onClearGridSelection,
    onCellInput: handleCellInput,
  });

  useEffect(() => () => {
    if (validationRenewalTimerRef.current !== null) {
      clearTimeout(validationRenewalTimerRef.current);
    }
  }, []);

  useEffect(() => {
    if (!isPresentationCompleted) {
      activeGameplayHadFocusRef.current = false;
      return;
    }

    if (!activeGameplayHadFocusRef.current || typeof document === "undefined") return;

    const activeElement = document.activeElement;
    if (!activeElement || activeElement === document.body || activeGameplayRef.current?.contains(activeElement)) {
      completionStageRef.current?.focus({ preventScroll: true });
    }
    activeGameplayHadFocusRef.current = false;
  }, [isPresentationCompleted]);

  const newPuzzleControl = sudokuPuzzle ? (
    <SudokuNewPuzzleControl
      currentSeed={sudokuPuzzle.seed}
      difficulty={nextPuzzleDraft.difficulty}
      sudokuVariation={nextPuzzleDraft.sudokuVariation}
      seedLoadInput={seedLoadInput}
      disabled={isGenerating || !selectedPuzzleIsGeneratable}
      onDifficultyChange={(difficulty) => onNextPuzzleDraftChange({ difficulty })}
      onSudokuVariationChange={(sudokuVariation) => onNextPuzzleDraftChange({ sudokuVariation })}
      onSeedLoadInputChange={onSeedLoadInputChange}
      onNewPuzzle={onNewPuzzle}
      onToday={onToday}
      onLoadSeed={onLoadSeed}
    />
  ) : null;
  const historyActions = sudokuPuzzle ? (
    <PuzzleHistoryActions
      canUndo={canUndoGrid}
      canRedo={canRedoGrid}
      disabled={isGenerating || isSolved}
      onUndo={onUndoGrid}
      onRedo={onRedoGrid}
    />
  ) : null;
  const currentPuzzleCrown = sudokuPuzzle ? (
    <CurrentPuzzleHeader
      key={puzzleArrivalIdentity ?? undefined}
      puzzle={sudokuPuzzle}
      historyControl={historyActions}
      newPuzzleControl={newPuzzleControl}
      isArriving={isPuzzleArriving}
    />
  ) : null;

  const validationMessage = !isSolved && gridCheckFeedbackTone ? statusMessage : "";
  const validation = (
    <p
      key={validationPresentationKey}
      class={`grid-validation-message sudoku-validation-message ${validationMessage ? gridCheckFeedbackTone : "is-idle"}${validationMessage && validationIsRenewing ? " is-renewing" : ""}`}
      aria-hidden={validationMessage ? undefined : true}
      aria-live="polite"
    >
      {validationMessage || "\u00a0"}
    </p>
  );

  const digitPad = sudokuPuzzle ? (
    <NumericGridDigitPad
      title={sudokuPuzzle.title}
      digits={numericInput.digits}
      activeValue={numericInput.activeValue}
      canClearSelectedCell={numericInput.canClearSelectedCell}
      disabled={isSolved || isGenerating}
      onDigit={numericInput.setSelectedValue}
      onClear={numericInput.clearSelectedValue}
    />
  ) : null;

  const completionDock = isSolved ? (
    <section
      class="completion-dock terminal-solved"
      aria-hidden={completion.phase !== "completed" || undefined}
      aria-live={isPresentationCompleted ? "polite" : "off"}
      aria-label="Sudoku solved"
    >
      <div class="completion-dock-copy">
        <span class="completion-dock-mark" aria-hidden="true">✓</span>
        <strong>Puzzle solved</strong>
      </div>
      <div class="puzzle-actions">
        <button
          class="sudoku-reset-action"
          type="button"
          onClick={() => onReset()}
          disabled={isGenerating}
          tabIndex={isPresentationCompleted ? 0 : -1}
          aria-label="Reset current Sudoku"
        >
          Reset
        </button>
        <PuzzleShareButton intent="progress" disabled={isGenerating || !isPresentationCompleted} tabIndex={isPresentationCompleted ? 0 : -1} />
        <button
          class="terminal-next-action"
          type="button"
          onClick={() => onNewPuzzle()}
          disabled={isGenerating}
          tabIndex={isPresentationCompleted ? 0 : -1}
        >
          Next puzzle
        </button>
      </div>
    </section>
  ) : null;

  const recent = useRecentMove(puzzleArrivalIdentity, gridCells);
  const hint = useHintPanel("sudoku", gridCells, isSolved || isGenerating, () =>
    sudokuPuzzle && gridCells ? numberHint(sudokuPuzzle, gridCells,
      selectedGridCell ? selectedGridCell.row * sudokuPuzzle.width + selectedGridCell.column : undefined, recent.current.index)
      : { prompt: "No board available." });
  const gameplay = sudokuPuzzle ? (
    <div class="gameplay-control-stack">
      <div class="completion-control-stage" data-phase={completion.phase} ref={completionStageRef} tabIndex={-1}>
        <div
          class="completion-control-layer completion-control-playing gameplay-active-controls"
          aria-hidden={isSolved || undefined}
          inert={isSolved}
          ref={activeGameplayRef}
          onFocusCapture={() => {
            activeGameplayHadFocusRef.current = true;
          }}
          onBlurCapture={(event) => {
            const nextTarget = event.relatedTarget;
            if (nextTarget instanceof Node && activeGameplayRef.current?.contains(nextTarget)) return;
            if (nextTarget) activeGameplayHadFocusRef.current = false;
          }}
        >
          {digitPad}
          <div class="gameplay-primary-secondary-actions" aria-label="Current Sudoku actions">
            <button class="gameplay-primary-action" type="button" onClick={() => { hint.dismiss(); handleCheck(); }} disabled={isSolved || isGenerating}>Check</button>
            {hint.control}
            <button class="gameplay-secondary-action" type="button" onClick={() => onReset()} disabled={isGenerating}>Reset</button>
          </div>
          {validation}
        </div>
        {completionDock ? <div class="completion-control-layer completion-control-solved">{completionDock}</div> : null}
      </div>
    </div>
  ) : null;

  const loadingBoard = (
    <section class="puzzle-panel puzzle-loading-panel" aria-live="polite" aria-label="Sudoku is being prepared">
      <div class="puzzle-loading-copy"><strong>Preparing Sudoku</strong></div>
      <div class="puzzle-loading-grid" aria-hidden="true">{Array.from({ length: 9 }, (_, index) => <span key={index} />)}</div>
    </section>
  );

  const board = sudokuPuzzle && gridCells ? (
    <section
      key={puzzleArrivalIdentity ?? undefined}
      class={`puzzle-panel${isPuzzleArriving ? " puzzle-arrival" : ""}`}
      aria-label="Generated puzzle preview"
    >
      <GridPuzzlePreview highlights={hint.highlights}
        puzzle={sudokuPuzzle}
        cells={gridCells}
        selectedGridCell={selectedGridCell}
        numericSelectedCell={numericInput.selectedCell}
        numericActiveValue={numericInput.activeValue}
        completionPhase={completion.phase}
        disabled={isGenerating}
        onCompletionAnimationEnd={completion.completePresentation}
        onCellClick={onCellClick}
        onCellInput={handleCellInput}
      />
    </section>
  ) : isGenerating ? loadingBoard : null;

  const playComposition = sudokuPuzzle && gridCells ? (
    <div class="sudoku-play-composition" inert={isGenerating}>
      <section class="sudoku-play-board" aria-label="Puzzle board">{board}</section>
      <section class="sudoku-play-controls" aria-label="Gameplay controls" data-board-controls>{gameplay}</section>
    </div>
  ) : null;

  return (
    <PuzzleWorkspaceLayout
      className="sudoku-workspace"
      crown={currentPuzzleCrown}
      pendingReplacement={isGenerating && Boolean(playComposition)}
      play={playComposition}
      board={playComposition ? null : board}
    />
  );
};
