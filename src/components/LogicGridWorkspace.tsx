import { useState } from "preact/hooks";
import type { PuzzleDifficulty } from "../catalog/types";
import { describeClue, entityLabel } from "../games/logicGrid/model";
import { analyzeLogicMarks, incorrectLogicMarks, isLogicGridSolved } from "../games/logicGrid/rules";
import { solvedTerminalState } from "../app/puzzleTerminalState";
import { CurrentPuzzleHeader, getPuzzleArrivalIdentity, usePuzzleArrival } from "./CurrentPuzzleIdentity";
import { NewPuzzleCommand } from "./NewPuzzleCommand";
import { PuzzleHistoryActions } from "./PuzzleHistoryActions";
import { PuzzleTerminalDock } from "./PuzzleTerminalDock";
import { PuzzleWorkspaceLayout } from "./PuzzleWorkspaceLayout";
import type { GridPuzzleWorkspaceProps } from "./PuzzleWorkspace.types";
import "../site/logic-grid.css";

const difficulties: PuzzleDifficulty[] = ["Easy","Medium","Hard","Expert"];
const sizes = [3,4];
type Mark = "yes" | "no";

export const LogicGridWorkspace = ({
  checkedClues = [], onCheckedCluesChange,
  puzzle, gridCells, selectedPuzzleIsGeneratable, isGenerating, nextPuzzleDraft, seedLoadInput,
  onSeedLoadInputChange, onNextPuzzleDraftChange, onNewPuzzle, onToday, onLoadSeed, onReset, onCellInput,
  canUndoGrid, canRedoGrid, canUndoGridNow, canRedoGridNow, onUndoGrid, onRedoGrid,
}: GridPuzzleWorkspaceProps) => {
  const board = puzzle?.kind === "grid" && puzzle.puzzleId === "logic-grid" ? puzzle : null;
  const scenario = board?.logicScenario;
  const cells = board ? gridCells : null;
  const identity = board ? getPuzzleArrivalIdentity(board) : null;
  const arriving = usePuzzleArrival(identity);
  const [interaction, setInteraction] = useState<{identity: string | null; mode: Mark; focus: number}>({identity, mode:"yes",focus:0});
  const state: typeof interaction = interaction.identity === identity ? interaction : {identity,mode:"yes" as const,focus:0};
  const [check, setCheck] = useState<{cells: typeof cells; errors: number[]} | null>(null);
  const checked = check?.cells === cells ? check : null;
  const disabled = isGenerating || !selectedPuzzleIsGeneratable;
  const solved = Boolean(board && cells && isLogicGridSolved(board,cells));
  const { marks, conflict } = board && cells ? analyzeLogicMarks(board,cells) : { marks: [], conflict: false };
  const pairs = scenario?.categories.flatMap((a,i) => scenario.categories.slice(i+1).map(b => a.label + " × " + b.label)) ?? [];
  const area = board ? board.width ** 2 : 1;
  const active = Math.floor(state.focus / area);
  const reset = () => onReset(() => {setCheck(null);setInteraction({identity,mode:"yes",focus:0});});
  const hint = () => {
    if (!board || !cells || !board.answerKey || disabled || solved) return;
    const i = incorrectLogicMarks(board,cells)[0] ?? marks.findIndex((m,j) => !m && board.answerKey![j] === "yes");
    if (i >= 0) {setInteraction({...state,focus:i});setCheck(null);onCellInput(cells[i],board.answerKey[i]);}
  };

  return <PuzzleWorkspaceLayout className="logic-grid-workspace" playColumnMax={1100}
    crown={board ? <CurrentPuzzleHeader key={identity ?? undefined} puzzle={board} isArriving={arriving}
      historyControl={<PuzzleHistoryActions canUndo={canUndoGrid} canRedo={canRedoGrid} disabled={disabled || solved}
        canUndoNow={canUndoGridNow} canRedoNow={canRedoGridNow} onUndo={onUndoGrid} onRedo={onRedoGrid}/>}
      newPuzzleControl={<NewPuzzleCommand puzzleTitle="Logic Grid" currentSeed={board.seed}
        configurationSummary={`${nextPuzzleDraft.difficulty} · ${nextPuzzleDraft.width} items · ${nextPuzzleDraft.height} categories`}
        seedLoadInput={seedLoadInput} disabled={disabled}
        onSeedLoadInputChange={onSeedLoadInputChange} onNewPuzzle={onNewPuzzle} onToday={onToday} onLoadSeed={onLoadSeed}
        info={<>
          <p>Each event has exactly one item from every category. Mark a match with ✓ or an exclusion with ×. Fainter symbols are consequences of your confirmed matches, not additional clues.</p>
          <p>Choose Match or Exclude, then select a square; select the same explicit mark again to clear it. Right-click excludes. Use arrows to move and Space or Enter to mark, M to match, X to exclude, or Delete to clear.</p>
          <p>Tick clues as you use them. Check identifies incorrect explicit marks; Hint reveals or corrects one association. Solve by connecting every event; you need not manually fill inferred exclusions.</p>
        </>}
        settings={<>
          <label><span>Items per category</span><select value={nextPuzzleDraft.width} disabled={disabled}
            onChange={e => onNextPuzzleDraftChange({width:Number(e.currentTarget.value)})}>{sizes.map(n => <option key={n} value={n}>{n}</option>)}</select></label>
          <label><span>Categories</span><select value={nextPuzzleDraft.height} disabled={disabled}
            onChange={e => onNextPuzzleDraftChange({height:Number(e.currentTarget.value)})}>{sizes.map(n => <option key={n} value={n}>{n}</option>)}</select></label>
          <label><span>Difficulty</span><select value={nextPuzzleDraft.difficulty} disabled={disabled}
            onChange={e => onNextPuzzleDraftChange({difficulty:e.currentTarget.value as PuzzleDifficulty})}>{difficulties.map(d => <option key={d} value={d}>{d}</option>)}</select></label>
        </>}
      />}/> : null}
    pendingReplacement={isGenerating && Boolean(board && cells)}
    board={board && scenario && cells ? <section class={`puzzle-panel logic-grid-panel${arriving ? " puzzle-arrival" : ""}`} inert={isGenerating} aria-label="Logic Grid puzzle">
      <aside class="logic-grid-clues">
        <h2>{scenario.title}</h2>
        <p>{scenario.premise}</p>
        <ol>{scenario.clues.map((clue,i) => <li key={i}>
          <label class={checkedClues.includes(i) ? "used" : ""}>
            <input type="checkbox" checked={checkedClues.includes(i)} disabled={disabled || solved}
              onChange={() => onCheckedCluesChange?.(checkedClues.includes(i) ? checkedClues.filter(n=>n!==i) : [...checkedClues,i])}/>
            <span>{describeClue(scenario,board.width,clue)}</span>
          </label>
        </li>)}</ol>
      </aside>
      <div class="logic-grid-play">
        <select class="logic-grid-picker" aria-label="Category pair" value={active}
          onChange={e => setInteraction({...state, focus:Number(e.currentTarget.value)*area})}>
          {pairs.map((pair,i) => <option key={pair} value={i}>{pair}</option>)}
        </select>
        {!solved && <div class="logic-grid-mode" role="group" aria-label="Mark action">
          {(["yes","no"] as const).map(mode => <button key={mode} type="button" aria-pressed={state.mode === mode} disabled={disabled}
            onClick={() => setInteraction({...state,mode})}>{mode === "yes" ? "✓ Match" : "× Exclude"}</button>)}
        </div>}
        <div class="logic-grid-matrices">
          {scenario.categories.map((a,ai) => scenario.categories.slice(ai+1).map((b,bi) => {
            const bj = ai+bi+1;
            return <table key={`${ai}:${bj}`} class="logic-grid-matrix" data-active={pairs[active] === a.label + " × " + b.label ? "true" : "false"}>
              <caption>{a.label} × {b.label}</caption>
              <thead><tr><td/>{b.items.map(item => <th key={item} scope="col">{item}</th>)}</tr></thead>
              <tbody>{a.items.map((item,ri) => <tr key={item}>
                <th scope="row">{item}</th>{b.items.map((other,ci) => {
                  const index = cells.findIndex(c => c.row === ai*board.width+ri && c.column === bj*board.width+ci);
                  const cell = cells[index];
                  const mark = marks[index];
                  const inferred = !cell.value && Boolean(mark);
                  const act = (action: Mark | "") => {
                    if (disabled || solved) return;
                    setCheck(null);onCellInput(cell,cell.value === action ? "" : action);
                  };
                  return <td key={other}><button type="button" data-logic-index={index}
                    data-workspace-play-focus={state.focus === index ? "" : undefined}
                    tabIndex={state.focus === index ? 0 : -1} aria-disabled={disabled || solved || undefined}
                    class={`logic-grid-square${mark ? " is-"+mark : ""}${inferred ? " inferred" : ""}${checked?.errors.includes(index) ? " incorrect" : ""}`}
                    aria-label={`${entityLabel(scenario,board.width,cell.row)} and ${entityLabel(scenario,board.width,cell.column)}: ${mark === "yes" ? "match" : mark === "no" ? "excluded" : "unmarked"}${inferred ? ", inferred" : ""}${checked?.errors.includes(index) ? ", incorrect" : ""}`}
                    onFocus={() => setInteraction({...state,focus:index})} onClick={() => act(state.mode)}
                    onContextMenu={e => {e.preventDefault();act("no");}}
                    onKeyDown={e => {
                      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
                      const key = e.key.toLowerCase();
                      if (["m","x","delete","backspace"].includes(key)) {e.preventDefault();if (!e.repeat) act(key === "m" ? "yes" : key === "x" ? "no" : "");return;}
                      if (e.repeat && ["Enter"," "].includes(e.key)) {e.preventDefault();return;}
                      const dir = ({ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]} as Record<string,number[]>)[e.key];
                      if (!dir) return;
                      e.preventDefault();
                      const row=ri+dir[0],col=ci+dir[1];
                      let target = index;
                      if (row>=0 && row<board.width && col>=0 && col<board.width) {
                        target=cells.findIndex(c=>c.row===ai*board.width+row && c.column===bj*board.width+col);
                      } else if (dir[1]) {
                        // Move between adjacent pair matrices at their horizontal boundary.
                        const next = index + (dir[1]>0 ? board.width*(board.width-ri-1)+1 : -board.width*ri-1);
                        if (next>=0 && next<cells.length) target=next;
                      } else {
                        target=Math.max(0,Math.min(cells.length-1,index+dir[0]*board.width));
                      }
                      const nextButton = e.currentTarget.closest(".logic-grid-matrices")?.querySelector<HTMLButtonElement>(`[data-logic-index="${target}"]`);
                      if (nextButton?.getClientRects().length) nextButton.focus();
                    }}><span aria-hidden="true">{mark === "yes" ? "✓" : mark === "no" ? "×" : ""}</span></button></td>;
                })}
              </tr>)}</tbody>
            </table>;
          }))}
        </div>
      </div>
    </section> : isGenerating ? <section class="puzzle-panel puzzle-loading-panel" aria-live="polite"><div class="puzzle-loading-copy"><strong>Generating Logic Grid</strong></div></section> : null}
    gameplay={board && cells ? <div class="gameplay-control-stack">
      {solved ? <PuzzleTerminalDock state={solvedTerminalState} label="All events matched!" disabled={disabled} onReset={reset} onNextPuzzle={() => onNewPuzzle()}/> :
        <><div class="puzzle-actions logic-grid-actions">
          <button type="button" disabled={disabled} onClick={() => {
            const errors = incorrectLogicMarks(board,cells);
            setCheck({cells,errors});
            if (errors.length) setInteraction({...state,focus:errors[0]});
          }}>Check</button>
          <button type="button" disabled={disabled} onClick={hint}>Hint</button>
          <button class="gameplay-secondary-action" type="button" disabled={disabled} onClick={reset}>Reset</button>
        </div><p class="logic-grid-feedback" role="status">{conflict ? "Your marks contradict each other. Inferences paused. " : ""}{checked ? checked.errors.length ? `${checked.errors.length} incorrect ${checked.errors.length === 1 ? "mark" : "marks"}.` : "Looks good so far." : "\u00a0"}</p></>}
    </div> : null}
  />;
};
