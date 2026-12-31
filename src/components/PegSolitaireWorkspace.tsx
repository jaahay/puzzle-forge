import { MeasuredBoard } from "./MeasuredBoard";
import { useEffect, useState } from "preact/hooks";
import { generatePegStart } from "../games/pegSolitaire/generate";
import { findPegHint, legalPegJumps, pegCount, pegPosition, type PegHint } from "../games/pegSolitaire/rules";
import { solvedTerminalState } from "../app/puzzleTerminalState";
import { CurrentPuzzleHeader, getPuzzleArrivalIdentity, usePuzzleArrival } from "./CurrentPuzzleIdentity";
import { NewPuzzleCommand } from "./NewPuzzleCommand";
import { PuzzleHistoryActions } from "./PuzzleHistoryActions";
import { PuzzleTerminalDock } from "./PuzzleTerminalDock";
import { PuzzleWorkspaceLayout } from "./PuzzleWorkspaceLayout";
import type { GridPuzzleWorkspaceProps } from "./PuzzleWorkspace.types";
import "../site/peg-solitaire.css";

export const PegSolitaireWorkspace = ({
  puzzle, gridCells, selectedGridCell, selectedPuzzleIsGeneratable, isGenerating,
  seedLoadInput, onSeedLoadInputChange, onNewPuzzle, onToday, onLoadSeed, onReset,
  canUndoGrid, canRedoGrid, canUndoGridNow, canRedoGridNow, onUndoGrid, onRedoGrid, onCellClick,
}: GridPuzzleWorkspaceProps) => {
  const board = puzzle?.kind === "grid" && puzzle.puzzleId === "peg-solitaire" ? puzzle : null;
  const cells = board ? gridCells : null;
  const position = cells ? pegPosition(cells) : 0n;
  const count = cells ? pegCount(cells) : 0;
  const solved = count === 1;
  const moves = legalPegJumps(position);
  const stuck = count > 1 && moves.length === 0;
  const [hint, setHint] = useState<{ id: string; position: bigint; result: PegHint } | null>(null);
  const activeHint = hint?.id === board?.id && hint?.position === position ? hint.result : null;
  useEffect(() => setHint(null), [board?.id, position]);
  const [focused, setFocused] = useState(24);
  const selected = selectedGridCell ? selectedGridCell.row * 7 + selectedGridCell.column : null;
  const destinations = new Set(moves.filter(j => j.from === selected).map(j => j.to));
  const arrivalIdentity = board ? getPuzzleArrivalIdentity(board) : null;
  const isArriving = usePuzzleArrival(arrivalIdentity);
  const disabled = isGenerating || !selectedPuzzleIsGeneratable;
  const reset = () => onReset(() => setHint(null));
  const requestHint = () => {
    if (!board || disabled || solved || stuck) return;
    if (selected !== null && cells?.[selected]?.value === "●") onCellClick(cells[selected]);
    const start = generatePegStart(board.seed);
    setHint({ id: board.id, position, result: findPegHint(position, start.solution, start.position) });
  };
  const message = stuck ? "No jumps remain. Undo or reset." :
    activeHint?.kind === "dead-end" ? "No solution from here. Try undoing." :
    activeHint?.kind === "unknown" ? "Search limit reached; solvability is unknown." :
    activeHint?.kind === "move" ? "Try the highlighted jump." :
    selected !== null && destinations.size === 0 ? "No jumps from this peg." : "";

  return <PuzzleWorkspaceLayout
    className="peg-solitaire-workspace"
    crown={board ? <CurrentPuzzleHeader
      key={arrivalIdentity ?? undefined} puzzle={board} isArriving={isArriving}
      historyControl={<PuzzleHistoryActions
        canUndo={canUndoGrid} canRedo={canRedoGrid} disabled={disabled}
        canUndoNow={canUndoGridNow} canRedoNow={canRedoGridNow}
        onUndo={onUndoGrid} onRedo={onRedoGrid}
      />}
      newPuzzleControl={<NewPuzzleCommand
        puzzleTitle="Peg Solitaire" currentSeed={board.seed} configurationSummary="English board · 33 holes"
        seedLoadInput={seedLoadInput} disabled={disabled}
        onSeedLoadInputChange={onSeedLoadInputChange} onNewPuzzle={onNewPuzzle} onToday={onToday} onLoadSeed={onLoadSeed}
        info={<p>Select a peg, then an empty hole two spaces away horizontally or vertically. The peg you jump over is removed. Leave just one peg to win. Enter the seed “classic” for the traditional full board with its center empty.</p>}
      />}
    /> : null}
    pendingReplacement={isGenerating && Boolean(board && cells)}
    board={board && cells ? <>
      {!solved && <strong class="board-counter" aria-live="polite">{count} pegs left</strong>}
      <MeasuredBoard>
        <section class={`puzzle-panel peg-solitaire-panel${isArriving ? " puzzle-arrival" : ""}`} aria-label="Peg Solitaire board" inert={isGenerating}>
        <div class="peg-board" role="group" aria-label="33-hole English board">
          {cells.map(cell => {
            const index = cell.row * 7 + cell.column;
            if (cell.locked) return <span key={index} class="peg-board-gap" aria-hidden="true" />;
            const occupied = cell.value === "●";
            const isSelected = selected === index && occupied;
            const target = destinations.has(index);
            const hinted = activeHint?.kind === "move" && (activeHint.jump.from === index || activeHint.jump.to === index);
            return <button key={index} type="button"
              class={`peg-hole${occupied ? " has-peg" : ""}${isSelected ? " is-selected" : ""}${target ? " is-target" : ""}${hinted ? " is-hinted" : ""}${solved && occupied ? " is-last-peg" : ""}`}
              aria-label={`${cell.ariaLabel}${target ? ", legal destination" : ""}${hinted ? ", suggested jump" : ""}`}
              aria-pressed={occupied ? isSelected : undefined}
              aria-disabled={solved || stuck || disabled || undefined}
              tabIndex={focused === index ? 0 : -1}
              data-peg-index={index}
              data-workspace-play-focus={focused === index ? "" : undefined}
              onFocus={() => setFocused(index)}
              onClick={() => {
                if (disabled || solved || stuck) return;
                if (activeHint?.kind === "move" && occupied && activeHint.jump.from !== index) setHint(null);
                onCellClick(cell);
              }}
              onKeyDown={event => {
                const delta = { ArrowUp: -7, ArrowDown: 7, ArrowLeft: -1, ArrowRight: 1 }[event.key];
                if (!delta || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
                const next = index + delta;
                if (Math.abs(delta) === 1 && Math.floor(index / 7) !== Math.floor(next / 7)) return;
                const destination = event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-peg-index="${next}"]`);
                event.preventDefault();
                destination?.focus();
              }}>
              <span class="peg-piece" aria-hidden="true" />
            </button>;
          })}
        </div>
      </section>
      </MeasuredBoard>
    </> : isGenerating ? <section class="puzzle-panel puzzle-loading-panel" aria-label="Peg Solitaire is generating" aria-live="polite">
      <div class="puzzle-loading-copy"><strong>Generating Peg Solitaire</strong></div>
      <div class="puzzle-loading-grid" aria-hidden="true">{Array.from({ length: 9 }, (_, index) => <span key={index} />)}</div>
    </section> : null}
    gameplay={board && cells ? <div class="gameplay-control-stack peg-controls">
      {solved ? <PuzzleTerminalDock state={solvedTerminalState} label="One peg remains!" disabled={disabled} onReset={reset} onNextPuzzle={() => onNewPuzzle()} /> :
        <>
          <div class="peg-control-row">
            <div class="puzzle-actions">
              <button type="button" onClick={requestHint} disabled={disabled || stuck}>Hint</button>
              <button class="gameplay-secondary-action" type="button" onClick={reset} disabled={disabled}>Reset</button>
            </div>
          </div>
          <p class="peg-feedback" role="status">{message || "\u00a0"}</p>
        </>}
    </div> : null}
  />;
};
