import { MeasuredBoard } from "./MeasuredBoard";
import { useState } from "preact/hooks";
import type { PuzzleDifficulty } from "../catalog/types";
import { incorrectEdges, isSlitherlinkSolved, makeTopology, nextEdgeMark } from "../games/slitherlink/rules";
import { solvedTerminalState } from "../app/puzzleTerminalState";
import { CurrentPuzzleHeader, getPuzzleArrivalIdentity, usePuzzleArrival } from "./CurrentPuzzleIdentity";
import { NewPuzzleCommand } from "./NewPuzzleCommand";
import { PuzzleHistoryActions } from "./PuzzleHistoryActions";
import { PuzzleTerminalDock } from "./PuzzleTerminalDock";
import { PuzzleWorkspaceLayout } from "./PuzzleWorkspaceLayout";
import type { GridPuzzleWorkspaceProps } from "./PuzzleWorkspace.types";
import "../site/slitherlink.css";

const difficulties: PuzzleDifficulty[] = ["Easy", "Medium", "Hard", "Expert"];
const sizes = [5,6,7,8,9,10];

export const SlitherlinkWorkspace = ({
  puzzle, gridCells, selectedPuzzleIsGeneratable, isGenerating, nextPuzzleDraft, seedLoadInput,
  onSeedLoadInputChange, onNextPuzzleDraftChange, onNewPuzzle, onToday, onLoadSeed, onReset, onCellInput,
  canUndoGrid, canRedoGrid, canUndoGridNow, canRedoGridNow, onUndoGrid, onRedoGrid,
}: GridPuzzleWorkspaceProps) => {
  const board = puzzle?.kind === "grid" && puzzle.puzzleId === "slitherlink" ? puzzle : null;
  const cells = board ? gridCells : null;
  const identity = board ? getPuzzleArrivalIdentity(board) : null;
  const isArriving = usePuzzleArrival(identity);
  const [interaction, setInteraction] = useState<{ identity: string | null; mode: "line" | "cross"; focus: number }>({ identity, mode: "line", focus: 0 });
  const [check, setCheck] = useState<{ cells: typeof cells; errors: number[] } | null>(null);
  const mode = interaction.identity === identity ? interaction.mode : "line";
  const focused = interaction.identity === identity ? interaction.focus : 0;
  const solved = Boolean(board && cells && isSlitherlinkSolved(board, cells));
  const disabled = isGenerating || !selectedPuzzleIsGeneratable;
  const topology = board ? makeTopology(board.width, board.height) : null;
  const checked = check && check.cells === cells ? check : null;
  const reset = () => onReset(() => { setCheck(null); setInteraction({ identity, mode: "line", focus: 0 }); });
  const hint = () => {
    if (!board || !cells || disabled || solved || !board.answerKey) return;
    const i = incorrectEdges(board, cells)[0] ?? cells.findIndex((c, index) => !c.value && board.answerKey?.[index] === "line");
    if (i >= 0) onCellInput(cells[i], board.answerKey[i] === "line" ? "line" : "cross");
  };

  return <PuzzleWorkspaceLayout className="slitherlink-workspace"
    crown={board ? <CurrentPuzzleHeader key={identity ?? undefined} puzzle={board} isArriving={isArriving}
      historyControl={<PuzzleHistoryActions canUndo={canUndoGrid} canRedo={canRedoGrid} disabled={disabled || solved}
        canUndoNow={canUndoGridNow} canRedoNow={canRedoGridNow} onUndo={onUndoGrid} onRedo={onRedoGrid} />}
      newPuzzleControl={<NewPuzzleCommand puzzleTitle="Slitherlink" currentSeed={board.seed}
        configurationSummary={`${nextPuzzleDraft.difficulty} · ${nextPuzzleDraft.width}×${nextPuzzleDraft.height}`}
        seedLoadInput={seedLoadInput} disabled={disabled}
        onSeedLoadInputChange={onSeedLoadInputChange} onNewPuzzle={onNewPuzzle} onToday={onToday} onLoadSeed={onLoadSeed}
        info={<>
          <p>Draw one closed loop along the edges between dots, without crossing or branching. Each number counts the loop edges surrounding that square. Blank squares have no clue.</p>
          <p>Choose Line or Exclude, then tap an edge; tap it again to clear it. Right-click excludes or clears an edge. With a keyboard, use arrow keys to move and Space or Enter to mark; L draws a line and X excludes it.</p>
          <p>Check identifies incorrect marks. Hint reveals or corrects one edge and can be undone. Exclusion marks are optional for completion.</p>
        </>}
        settings={<>
          <label><span>Width</span><select value={nextPuzzleDraft.width} disabled={disabled} onChange={e => onNextPuzzleDraftChange({ width: Number(e.currentTarget.value) })}>{sizes.map(size => <option key={size} value={size}>{size}</option>)}</select></label>
          <label><span>Height</span><select value={nextPuzzleDraft.height} disabled={disabled} onChange={e => onNextPuzzleDraftChange({ height: Number(e.currentTarget.value) })}>{sizes.map(size => <option key={size} value={size}>{size}</option>)}</select></label>
          <label><span>Difficulty</span><select value={nextPuzzleDraft.difficulty} disabled={disabled} onChange={e => onNextPuzzleDraftChange({ difficulty: e.currentTarget.value as PuzzleDifficulty })}>{difficulties.map(d => <option key={d} value={d}>{d}</option>)}</select></label>
        </>}
      />} /> : null}
    pendingReplacement={isGenerating && Boolean(board && cells)}
    board={board && cells && topology ? <MeasuredBoard minimum={board.width * 44 + 40}><section class={`puzzle-panel slitherlink-panel${isArriving ? " puzzle-arrival" : ""}`} aria-label="Slitherlink board" inert={isGenerating}>
      <div class="slitherlink-scroll" style={{ "--loop-width": board.width, "--loop-height": board.height }}>
        <div class={`slitherlink-board${solved ? " is-solved" : ""}`} role="group" aria-label={`${board.width} by ${board.height} loop puzzle`}>
          {topology.vertices.map((_, i) => <span key={`dot-${i}`} class="slitherlink-dot" aria-hidden="true"
            style={{ left: `${(i % (board.width+1))/board.width*100}%`, top: `${Math.floor(i/(board.width+1))/board.height*100}%` }} />)}
          {board.slitherlinkClues?.map((clue, i) => clue === null ? null : <span key={`clue-${i}`} class="slitherlink-clue"
            style={{ left: `${(i%board.width+.5)/board.width*100}%`, top: `${(Math.floor(i/board.width)+.5)/board.height*100}%` }}
            aria-label={`Row ${Math.floor(i/board.width)+1}, column ${i%board.width+1}: ${clue}`}>{clue}</span>)}
          {cells.map((cell, i) => {
            const horizontal = cell.row % 2 === 0;
            const outer = horizontal ? cell.row === 0 || cell.row === board.height * 2
              : cell.column === 0 || cell.column === board.width * 2;
            const related = topology.faces.flatMap((face, index) => face.includes(i) && board.slitherlinkClues?.[index] != null ?
              [`clue ${board.slitherlinkClues?.[index]} at row ${Math.floor(index/board.width)+1}, column ${index%board.width+1}`] : []);
            const act = (action: "line" | "cross") => {
              if (!disabled && !solved) { setCheck(null); onCellInput(cell, nextEdgeMark(cell.value, action)); }
            };
            return <button key={i} type="button"
              class={`slitherlink-edge ${horizontal ? "horizontal" : "vertical"}${outer ? " outer-edge" : ""}${cell.value ? " is-"+cell.value : ""}${checked?.errors.includes(i) ? " is-incorrect" : ""}`}
              style={{ left: `${cell.column/(2*board.width)*100}%`, top: `${cell.row/(2*board.height)*100}%` }}
              aria-label={`${horizontal ? "Horizontal" : "Vertical"} edge at lattice row ${Math.floor(cell.row/2)+1}, column ${Math.floor(cell.column/2)+1}: ${cell.value === "line" ? "line" : cell.value === "cross" ? "excluded" : "unmarked"}${related.length ? ", "+related.join(", ") : ""}${checked?.errors.includes(i) ? ", incorrect" : ""}`}
              aria-disabled={disabled || solved || undefined} data-loop-index={i} tabIndex={focused === i ? 0 : -1}
              data-workspace-play-focus={focused === i ? "" : undefined}
              onFocus={() => setInteraction({ identity, mode, focus: i })}
              onClick={() => act(mode)}
              onContextMenu={e => { e.preventDefault(); act("cross"); }}
              onKeyDown={e => {
                if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
                if (e.repeat && ["Enter", " "].includes(e.key)) { e.preventDefault(); return; }
                const key = e.key.toLowerCase();
                if (key === "l" || key === "x") { e.preventDefault(); if (!e.repeat) act(key === "l" ? "line" : "cross"); return; }
                const direction = { ArrowUp: [-1,0], ArrowDown: [1,0], ArrowLeft: [0,-1], ArrowRight: [0,1] }[e.key];
                if (!direction) return;
                e.preventDefault();
                let best = Infinity, target = -1;
                cells.forEach((candidate, j) => {
                  const dr = candidate.row-cell.row, dc = candidate.column-cell.column;
                  const forward = dr*direction[0]+dc*direction[1], sideways = Math.abs(dr*direction[1]-dc*direction[0]);
                  if (forward <= 0) return;
                  const score = forward*forward + 2*sideways*sideways;
                  if (score < best) { best = score; target = j; }
                });
                e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-loop-index="${target}"]`)?.focus();
              }}><span aria-hidden="true">{cell.value === "cross" ? "×" : ""}</span></button>;
          })}
        </div>
      </div>
    </section></MeasuredBoard> : isGenerating ? <section class="puzzle-panel puzzle-loading-panel" aria-label="Slitherlink is generating" aria-live="polite">
      <div class="puzzle-loading-copy"><strong>Generating Slitherlink</strong></div>
      <div class="puzzle-loading-grid" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <span key={i} />)}</div>
    </section> : null}
    gameplay={board && cells ? <div class="gameplay-control-stack">
      {solved ? <PuzzleTerminalDock state={solvedTerminalState} label="Loop complete!" disabled={disabled} onReset={reset} onNextPuzzle={() => onNewPuzzle()} /> :
        <>
          <div class="slitherlink-actions">
            <div class="slitherlink-mode" role="group" aria-label="Edge action">
              {(["line","cross"] as const).map(action => <button key={action} type="button" aria-pressed={mode === action} disabled={disabled}
                onClick={() => setInteraction({ identity, focus: focused, mode: action })}>{action === "line" ? "Line" : "Exclude"}</button>)}
            </div>
            <div class="puzzle-actions">
              <button type="button" disabled={disabled} onClick={() => setCheck({ cells, errors: incorrectEdges(board,cells) })}>Check</button>
              <button type="button" disabled={disabled} onClick={hint}>Hint</button>
              <button class="gameplay-secondary-action" type="button" disabled={disabled} onClick={reset}>Reset</button>
            </div>
          </div>
          <p class="slitherlink-feedback" role="status">{checked ? checked.errors.length ? `${checked.errors.length} incorrect ${checked.errors.length === 1 ? "mark" : "marks"}.` : "Looks good so far." : "\u00a0"}</p>
        </>}
    </div> : null}
  />;
};
