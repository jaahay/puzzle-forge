import { MeasuredBoard } from "./MeasuredBoard";
import { useState } from "preact/hooks";
import type { PuzzleDifficulty } from "../catalog/types";
import { getMinefield, isRevealed, mineCount, mineOutcome, minesweeperProfiles, type MineAction } from "../games/minesweeper/rules";
import { failedTerminalState, solvedTerminalState } from "../app/puzzleTerminalState";
import { CurrentPuzzleHeader, getPuzzleArrivalIdentity, usePuzzleArrival } from "./CurrentPuzzleIdentity";
import { NewPuzzleCommand } from "./NewPuzzleCommand";
import { PuzzleTerminalDock } from "./PuzzleTerminalDock";
import { PuzzleWorkspaceLayout } from "./PuzzleWorkspaceLayout";
import type { GridPuzzleWorkspaceProps } from "./PuzzleWorkspace.types";
import "../site/minesweeper.css";

const difficulties = Object.keys(minesweeperProfiles) as PuzzleDifficulty[];

export const MinesweeperWorkspace = ({
  puzzle, gridCells, selectedPuzzleIsGeneratable, isGenerating, nextPuzzleDraft,
  seedLoadInput, onSeedLoadInputChange, onNextPuzzleDraftChange, onNewPuzzle,
  onToday, onLoadSeed, onReset, onCellInput,
}: GridPuzzleWorkspaceProps) => {
  const board = puzzle?.kind === "grid" && puzzle.puzzleId === "minesweeper" ? puzzle : null;
  const cells = board ? gridCells : null;
  const identity = board ? getPuzzleArrivalIdentity(board) : null;
  const isArriving = usePuzzleArrival(identity);
  const [interaction, setInteraction] = useState<{ identity: string | null; mode: MineAction; focus: number }>({ identity, mode: "reveal", focus: 0 });
  const mode = interaction.identity === identity ? interaction.mode : "reveal";
  const focused = interaction.identity === identity ? interaction.focus : 0;
  const field = board && cells ? getMinefield(board, cells) : null;
  const outcome = board && cells ? mineOutcome(board, cells) : "playing";
  const terminal = outcome !== "playing";
  const disabled = isGenerating || !selectedPuzzleIsGeneratable;
  const draft = minesweeperProfiles[nextPuzzleDraft.difficulty];
  const reset = () => onReset(() => setInteraction({ identity, mode: "reveal", focus: 0 }));
  const controls = board && cells ? (
    <div class="gameplay-control-stack minesweeper-controls">
      {terminal ? <PuzzleTerminalDock state={outcome === "solved" ? solvedTerminalState : failedTerminalState()}
        label={outcome === "solved" ? "Minefield cleared!" : "Mine hit"}
        disabled={disabled} onReset={reset} onNextPuzzle={() => onNewPuzzle()} /> :
        <div class="minesweeper-control-row">
          <div class="minesweeper-mode" role="group" aria-label="Cell action">
            {(["reveal", "flag"] as const).map(action => <button key={action} type="button"
              aria-pressed={mode === action} disabled={disabled}
              onClick={() => setInteraction({ identity, focus: focused, mode: action })}>{action === "reveal" ? "Reveal" : "Flag"}</button>)}
          </div>
          <div class="puzzle-actions"><button class="gameplay-secondary-action" type="button" disabled={disabled} onClick={reset}>Reset</button></div>
        </div>}
    </div>
  ) : null;

  return <PuzzleWorkspaceLayout className="minesweeper-workspace"
    crown={board ? <CurrentPuzzleHeader key={identity ?? undefined} puzzle={board} isArriving={isArriving}
      newPuzzleControl={<NewPuzzleCommand puzzleTitle="Minesweeper" currentSeed={board.seed}
        configurationSummary={`${nextPuzzleDraft.difficulty} · ${draft.width}×${draft.height} · ${draft.mines} mines`}
        seedLoadInput={seedLoadInput} disabled={disabled}
        onSeedLoadInputChange={onSeedLoadInputChange} onNewPuzzle={onNewPuzzle} onToday={onToday} onLoadSeed={onLoadSeed}
        info={<>
          <p>Reveal every safe square. Numbers count mines in the eight surrounding squares. Your first reveal and its neighbors are always safe.</p>
          <p>Use Reveal or Flag, or right-click a square to toggle its flag. In Reveal mode, select an open number to reveal its remaining neighbors when its flag count matches. Incorrect flags can cause a mine hit.</p>
          <p>With the keyboard, use arrow keys to move, Enter or Space to use the selected action, F to flag, and R to reveal. The seed and first reveal determine the minefield; some positions may require a guess.</p>
        </>}
        settings={<label><span>Difficulty</span><select value={nextPuzzleDraft.difficulty} disabled={disabled}
          onChange={event => {
            const difficulty = event.currentTarget.value as PuzzleDifficulty;
            const { width, height } = minesweeperProfiles[difficulty];
            onNextPuzzleDraftChange({ difficulty, width, height });
          }}>
          {difficulties.map(difficulty => {
            const profile = minesweeperProfiles[difficulty];
            return <option key={difficulty} value={difficulty}>{difficulty} · {profile.width}×{profile.height} · {profile.mines} mines</option>;
          })}
        </select></label>}
      />} /> : null}
    pendingReplacement={isGenerating && Boolean(board && cells)}
    board={board && cells ? <>
      {!terminal && <strong class="board-counter" aria-live="polite">{cells.filter(cell => cell.value === "F").length}/{mineCount(board)} flagged</strong>}
      <MeasuredBoard aspect={board.width / board.height} minimum={board.width * 28 + 24}>
        <section style={{ "--mine-columns": board.width }} class={`puzzle-panel minesweeper-panel${isArriving ? " puzzle-arrival" : ""}`} aria-label="Minesweeper board" inert={isGenerating}>
        <div class="minesweeper-grid-scroll">
          <div class="minesweeper-board" role="group" aria-label={`${board.height} rows, ${board.width} columns`}>
            {cells.map((cell, index) => {
              const value = cell.value;
              const revealed = isRevealed(value);
              const flagged = value === "F";
              const clue = field?.[index];
              const mine = clue === -1;
              const hit = value === "X";
              const showMine = terminal && mine;
              const wrongFlag = outcome === "failed" && flagged && !mine;
              const symbol = hit || (showMine && !flagged && outcome === "failed") ? "✹" :
                wrongFlag ? "×" : flagged || (outcome === "solved" && mine) ? "⚑" : revealed && clue ? String(clue) : "";
              const label = hit ? "Mine hit" : wrongFlag ? "Incorrect flag" : showMine ? "Mine" :
                flagged ? "Flagged" : revealed ? clue ? `${clue} adjacent mines` : "Empty" : "Covered";
              const act = (action: MineAction) => { if (!disabled && !terminal) onCellInput(cell, action); };
              return <button key={index} type="button" class={`mine-cell${revealed ? " is-revealed" : ""}${flagged ? " is-flagged" : ""}${hit ? " is-hit" : ""}${wrongFlag ? " is-wrong-flag" : ""}${showMine ? " is-mine" : ""}`}
                data-clue={revealed ? clue : undefined} data-mine-index={index}
                aria-label={`Row ${cell.row + 1}, column ${cell.column + 1}: ${label}`}
                aria-disabled={terminal || disabled || undefined} tabIndex={focused === index ? 0 : -1}
                data-workspace-play-focus={focused === index ? "" : undefined}
                onFocus={() => setInteraction({ identity, mode, focus: index })}
                onClick={() => act(mode)}
                onContextMenu={event => { event.preventDefault(); act("flag"); }}
                onKeyDown={event => {
                  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
                  if (event.repeat && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); return; }
                  const key = event.key.toLowerCase();
                  if (key === "f" || key === "r") { event.preventDefault(); if (!event.repeat) act(key === "f" ? "flag" : "reveal"); return; }
                  const delta = { ArrowUp: -board.width, ArrowDown: board.width, ArrowLeft: -1, ArrowRight: 1 }[event.key];
                  if (!delta) return;
                  event.preventDefault();
                  const next = index + delta;
                  if (Math.abs(delta) === 1 && Math.floor(index / board.width) !== Math.floor(next / board.width)) return;
                  event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-mine-index="${next}"]`)?.focus();
                }}>
                <span aria-hidden="true">{symbol}</span>
              </button>;
            })}
          </div>
        </div>
      </section>
      </MeasuredBoard>
    </> : isGenerating ? <section class="puzzle-panel puzzle-loading-panel" aria-label="Minesweeper is generating" aria-live="polite">
      <div class="puzzle-loading-copy"><strong>Generating Minesweeper</strong></div>
      <div class="puzzle-loading-grid" aria-hidden="true">{Array.from({ length: 9 }, (_, index) => <span key={index} />)}</div>
    </section> : null}
    gameplay={controls}
  />;
};
