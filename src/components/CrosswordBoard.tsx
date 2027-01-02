import { useHintPanel } from "./Hints";
import { crosswordHint } from "../games/crossword/hint";
import { usePuzzleViewportSize } from "./usePuzzleViewportSize";
import type { ComponentChildren, JSX } from "preact";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { CrosswordBoard as Board, CrosswordDirection } from "../games/crossword/model";
import {
  activeCrosswordEntry, applyCrosswordKey, initialCrosswordSelection, crossingCrosswordEntry, crosswordClueGroups, selectCrosswordCell, selectCrosswordEntry,
  type CrosswordSelection,
} from "../games/crossword/interaction";
import { getCrosswordIncorrectCells, isCrosswordComplete, type CrosswordHistoryAction, type CrosswordProgress } from "../games/crossword/progress";
import { isPuzzleModalOpen, shouldHandlePuzzleShortcut } from "../interactions/keyboardOwnership";
import { getPuzzleHistoryShortcutAction } from "./PuzzleHistoryActions";
import { AlphabeticKeypad } from "./AlphabeticKeypad";
import type { CompletionPresentationPhase } from "./usePuzzleCompletionPresentation";
import "../site/crossword.css";

type Props = {
  board: Board;
  progress: CrosswordProgress;
  onProgressChange: (progress: CrosswordProgress) => void;
  onHistory: (action: CrosswordHistoryAction) => void;
  disabled?: boolean;
  resetVersion?: number;
  checked?: boolean;
  renderControls: (hint: ComponentChildren) => ComponentChildren;
  completionPhase: CompletionPresentationPhase;
};

const directionLabel = (direction: CrosswordDirection) => direction === "across" ? "Across" : "Down";

export const isCrosswordNavigatorInput = (key: string) =>
  /^[a-zA-Z]$/.test(key) || key === "Backspace" || key === "Delete";

// Reveal a selection inside its own scrolling surface, without moving the
// page, stealing keypad focus, or disturbing the other clue list.
export const revealWithin = (viewport: HTMLElement, target: HTMLElement) => {
  if (!viewport.clientWidth || !viewport.clientHeight) return;
  const { overflowX, overflowY } = getComputedStyle(viewport);
  const scrolls = (overflow: string) => overflow === "auto" || overflow === "scroll";
  const outer = viewport.getBoundingClientRect();
  const inner = target.getBoundingClientRect();
  const left = outer.left + viewport.clientLeft;
  const top = outer.top + viewport.clientTop;
  const right = left + viewport.clientWidth;
  const bottom = top + viewport.clientHeight;
  if (scrolls(overflowX) && viewport.scrollWidth > viewport.clientWidth) {
    if (inner.left < left) viewport.scrollLeft += inner.left - left;
    else if (inner.right > right) viewport.scrollLeft += inner.right - right;
  }
  if (scrolls(overflowY) && viewport.scrollHeight > viewport.clientHeight) {
    // An oversized clue cannot be fully revealed; prefer its beginning.
    if (inner.top < top || inner.height > viewport.clientHeight) viewport.scrollTop += inner.top - top;
    else if (inner.bottom > bottom) viewport.scrollTop += inner.bottom - bottom;
  }
};

// The parent owns the resource and progress. Only selection and focus live
// here; no private persistence, generation, or completion state.
export const CrosswordBoard = ({ board, progress, onProgressChange, onHistory, disabled = false, renderControls, completionPhase, resetVersion = 0, checked = false }: Props) => {
  // Reset only transient selection, not the surrounding controls or their focus.
  const identity = JSON.stringify([board.seed, board.checksum, resetVersion]);
  const [stored, setStored] = useState(() => ({ identity, selection: initialCrosswordSelection(board) }));
  const selection = stored.identity === identity ? stored.selection : initialCrosswordSelection(board);
  useEffect(() => {
    setStored(current => current.identity === identity ? current : { identity, selection: initialCrosswordSelection(board) });
  }, [identity, board]);
  const grid = useRef<HTMLDivElement>(null);
  const { ref: boardColumn, blockSize, isExpanded } = usePuzzleViewportSize<HTMLDivElement>();
  const gridViewport = useRef<HTMLDivElement>(null);
  const clueNavigator = useRef<HTMLDivElement>(null);
  const clueList = useRef<HTMLElement>(null);
  const groups = crosswordClueGroups(board);
  const shortList = groups.reduce((sum, group) => sum + group.entries.length, 0) <= 14;
  const [inlineClues, setInlineClues] = useState(false);
  useLayoutEffect(() => {
    const column = boardColumn.current;
    if (!column || typeof ResizeObserver === "undefined") return;
    const sync = () => setInlineClues(getComputedStyle(column).getPropertyValue("--inline-clues").trim() === "1");
    const observer = new ResizeObserver(sync);
    observer.observe(column);
    window.addEventListener("resize", sync);
    sync();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", sync);
    };
  }, [boardColumn, identity, isExpanded]);
  const closeClues = () => {
    const list = clueList.current;
    if (list?.matches(":popover-open")) list.hidePopover();
  };
  useLayoutEffect(closeClues, [identity, disabled]);
  useLayoutEffect(() => {
    // Native light dismissal does not cover Tab traversal. Close only after
    // focus reaches a destination outside both clue surfaces, so the browser
    // has no reason to restore the invoker or move the page.
    const dismissOnFocus = (event: FocusEvent) => {
      const list = clueList.current;
      const target = event.target;
      if (!list?.matches(":popover-open") || !(target instanceof Node)) return;
      if (!clueNavigator.current?.contains(target) && !list.contains(target)) list.hidePopover();
    };
    document.addEventListener("focusin", dismissOnFocus);
    return () => document.removeEventListener("focusin", dismissOnFocus);
  }, []);
  const pendingSelection = useRef<{ identity: string; selection: CrosswordSelection; focus: boolean; scroll: boolean; origin: Element | null } | null>(null);
  const large = Math.max(board.width, board.height) > 7;
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => setAnnouncement(""), [identity]);

  // A committed catalog choice can leave its select focused while generation
  // finishes. Hand off only that focus, never a later focused control or input.
  // Focus the non-editable group so arriving on mobile does not open a keyboard.
  useLayoutEffect(() => {
    if (disabled || isPuzzleModalOpen()) return;
    const focused = document.activeElement;
    if (focused instanceof HTMLSelectElement
        && focused.value === "crossword"
        && focused.closest("#puzzle-catalog")) {
      grid.current?.focus({ preventScroll: true });
    }
  }, [disabled, identity]);
  const clueId = useId();
  const helpId = useId();
  const entry = activeCrosswordEntry(board, selection);
  const crossing = crossingCrosswordEntry(board, selection);
  const entryId = (clue: NonNullable<typeof entry>) => `${clueId}-${clue.direction}-${clue.number}`;
  const describedBy = [entry && `${clueId}-active`, crossing && `${clueId}-crossing`].filter(Boolean).join(" ");
  const clueListId = `${clueId}-list`;
  const clueTextId = `${clueId}-text`;
  const activeClueId = entry ? entryId(entry) : null;
  useLayoutEffect(() => {
    if (!large || disabled) return;
    const viewport = gridViewport.current;
    const boardElement = grid.current;
    if (!viewport || !boardElement) return;
    // Resize independently of selection; read the current rendered cell
    // rather than replacing the observer for each navigation step.
    const observer = new ResizeObserver(() => {
      const target = boardElement.querySelector<HTMLElement>('button[aria-current="true"]');
      if (target) revealWithin(viewport, target);
    });
    observer.observe(viewport);
    observer.observe(boardElement);
    return () => observer.disconnect();
  }, [large, disabled, identity]);
  useLayoutEffect(() => {
    const root = clueList.current;
    if (!root || disabled || !activeClueId) return;
    // Native disclosure owns visibility and light dismissal. Reveal the
    // selected clue only inside its scrolling list, never via page focus.
    const reveal = () => {
      if (!inlineClues && !root.matches(":popover-open")) return;
      const target = root.querySelector<HTMLElement>('button[aria-current="true"]');
      const list = target?.closest("ul");
      if (target && list) {
        revealWithin(list, target);
        const groups = list.closest<HTMLElement>(".crossword-clue-groups");
        if (groups) revealWithin(groups, target);
        revealWithin(root, target);
      }
    };
    reveal();
    root.addEventListener("toggle", reveal);
    const observer = new ResizeObserver(reveal);
    observer.observe(root);
    return () => {
      root.removeEventListener("toggle", reveal);
      observer.disconnect();
    };
  }, [disabled, identity, activeClueId, inlineClues]);
  // Complete explicit selection requests after the selected cell and its
  // accessible clue associations have rendered. Native focus alone never
  // queues a request; a stale request cannot attach to a replacement board.
  useLayoutEffect(() => {
    const pending = pendingSelection.current;
    pendingSelection.current = null;
    if (disabled || isPuzzleModalOpen()) return;
    const request = pending?.identity === identity && pending.selection === selection ? pending : null;
    const target = grid.current?.querySelector<HTMLButtonElement>(`[data-crossword-cell="${selection.cell}"]`);
    if (!target) return;
    // Preserve a later deliberate focus change, but allow focus recovery when
    // completion disables the keypad button that initiated the final letter.
    if (request?.focus && document.activeElement !== target
        && (document.activeElement === request.origin || document.activeElement === document.body)) {
      target.focus({ preventScroll: true });
    }
    if (large && gridViewport.current) {
      if (request?.scroll) gridViewport.current.scrollIntoView({ block: "nearest", inline: "nearest" });
      revealWithin(gridViewport.current, target);
    } else if (request?.scroll) {
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [stored, identity, large, disabled, selection]);
  const solved = isCrosswordComplete(board, progress);
  const filled = !progress.letters.includes(".");
  const incorrect = new Set(checked ? getCrosswordIncorrectCells(board, progress) : []);
  const select = (next: CrosswordSelection, focus = true, scroll = false) => {
    const target = grid.current?.querySelector<HTMLButtonElement>(`[data-crossword-cell="${next.cell}"]`);
    // When focus stays on the selected cell, a direction change has no
    // native focus announcement. Keypad-retained focus announces separately.
    const changedInPlace = focus && target && document.activeElement === target
      && next.cell === selection.cell && next.direction !== selection.direction;
    const nextEntry = changedInPlace ? activeCrosswordEntry(board, next) : undefined;
    setAnnouncement(nextEntry ? `${nextEntry.number} ${directionLabel(nextEntry.direction)}. ${nextEntry.clue}.` : "");
    pendingSelection.current = { identity, selection: next, focus, scroll, origin: document.activeElement };
    setStored({ identity, selection: next });
  };
  const applyKey = (key: string, focus = true, from = selection, scroll = true, focusOnCompletion = false) => {
    if (disabled || isPuzzleModalOpen()) return false;
    const action = applyCrosswordKey(board, progress, from, key);
    if (!action) return false;
    if (action.progress !== progress) onProgressChange(action.progress);
    select(action.selection, focus || (focusOnCompletion && isCrosswordComplete(board, action.progress)), scroll);
    return action;
  };
  const hint = useHintPanel("crossword", [identity, selection.cell, selection.direction, progress.letters, checked].join(":"),
    disabled || solved, () => crosswordHint(board, progress.letters, selection), {
      label: "Reveal letter (row " + (Math.floor(selection.cell / board.width) + 1) + ", column " + (selection.cell % board.width + 1) + ")",
      run: () => { applyKey(board.solution[selection.cell]); },
    });
  const announceClue = (next: CrosswordSelection) => {
    const clue = activeCrosswordEntry(board, next);
    if (clue) setAnnouncement(`${clue.number} ${directionLabel(clue.direction)}. ${clue.clue}.`);
  };
  const traverseClue = (key: "Enter" | "Shift+Enter") => {
    const action = applyKey(key, false, selection, false);
    if (action) announceClue(action.selection);
  };
  const onNavigatorKeyDown = (event: JSX.TargetedKeyboardEvent<HTMLDivElement>) => {
    if (disabled || event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || isPuzzleModalOpen()) return;
    // A focused navigator remains operable as a native control. Physical
    // letters and deletion still edit the selected answer, without refocus.
    if (clueList.current?.matches(":popover-open") || !isCrosswordNavigatorInput(event.key)) return;
    const action = applyKey(event.key, false, selection, false);
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    const next = action.selection;
    const letter = action.progress.letters[next.cell];
    setAnnouncement(`Row ${Math.floor(next.cell / board.width) + 1}, column ${next.cell % board.width + 1}, ${letter === "." ? "empty" : letter}.`);
  };
  // Like Word Guess, the selected cell is ready even before DOM focus enters
  // the board. Claim only ordinary letters from an otherwise unowned page;
  // the grid handler owns focused editing and navigation.
  useLayoutEffect(() => {
    if (disabled || solved) return;
    const onPageKeyDown = (event: KeyboardEvent) => {
      if (!/^[a-zA-Z]$/.test(event.key) || !shouldHandlePuzzleShortcut(event, {
        modalOpen: isPuzzleModalOpen(),
      })) return;
      if (applyKey(event.key)) event.preventDefault();
    };
    document.addEventListener("keydown", onPageKeyDown);
    return () => document.removeEventListener("keydown", onPageKeyDown);
  });

  const onGridKeyDown = (event: JSX.TargetedKeyboardEvent<HTMLDivElement>) => {
    if (disabled || event.defaultPrevented || event.isComposing || isPuzzleModalOpen()) return;
    const target = event.target;
    const cell = target === event.currentTarget ? selection.cell
      : target instanceof HTMLButtonElement ? Number(target.dataset.crosswordCell) : NaN;
    if (!Number.isInteger(cell)) return;
    const history = getPuzzleHistoryShortcutAction(event);
    if (history) {
      // The cell is a puzzle input, not an independent native text history.
      event.preventDefault();
      event.stopPropagation();
      if (!disabled && !solved) onHistory(history);
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.shiftKey && event.key !== "Enter" && !/^[A-Z]$/.test(event.key)) return;
    if (event.repeat && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      return;
    }
    // Native focus may remain on a former cell after pointer clue navigation.
    // Selection, not the old focus target, determines the next edit.
    if (applyKey(event.shiftKey && event.key === "Enter" ? "Shift+Enter" : event.key, true, selection)) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const onScreenKey = (key: string, retainFocus: boolean) => {
    if (disabled || solved || isPuzzleModalOpen()) return;
    const action = applyKey(key, !retainFocus, selection, false, true);
    if (!action) return;
    if (retainFocus) {
      const next = action.selection;
      const nextEntry = activeCrosswordEntry(board, next);
      const letter = action.progress.letters[next.cell];
      const editedCell = key === "Backspace" ? next.cell : selection.cell;
      const position = (cell: number) => `row ${Math.floor(cell / board.width) + 1}, column ${cell % board.width + 1}`;
      const edit = key === "Backspace" && action.progress !== progress ? `Cleared ${position(editedCell)}. ` : /^[A-Z]$/.test(key) ? `${key} at ${position(editedCell)}. ` : "";
      setAnnouncement(`${edit}${nextEntry ? nextEntry.number + " " + directionLabel(nextEntry.direction) + ". " + (key === " " ? nextEntry.clue + ". " : "") : ""}${position(next.cell)}, ${letter === "." ? "empty" : letter}.`);
    }
  };

  return (
    <section class="crossword-surface" aria-label="Crossword">
      <div class={`crossword-play${large ? " large" : ""}`} data-inline={inlineClues ? "true" : undefined} data-short-list={shortList ? "true" : undefined} style={{ "--crossword-room": blockSize ? `${blockSize}px` : undefined, "--crossword-columns": board.width, "--crossword-aspect": board.width / board.height } as JSX.CSSProperties}>
      <div class="crossword-board-column" ref={boardColumn}>
        <div class="crossword-board-viewport" ref={gridViewport}>
        <div class="crossword-grid" ref={grid} tabIndex={-1} role="group" aria-label="Crossword letter cells"
          aria-describedby={helpId} data-workspace-play-focus onKeyDown={onGridKeyDown}>
          {board.blocks.map((block, cell) => {
            if (block) return <div key={cell} class="crossword-block" aria-hidden="true" />;
            const letter = progress.letters[cell] === "." ? "" : progress.letters[cell];
            const number = board.numbers[cell];
            const selected = cell === selection.cell;
            // Pointer activation preserves pre-click selection; focus alone never toggles direction.
            const inEntry = entry?.cells.includes(cell);
            return <div key={cell} class={`crossword-cell${inEntry ? " active-entry" : ""}${selected ? " selected" : ""}${incorrect.has(cell) ? " incorrect" : ""}`}>
              {number !== null && <span class="crossword-cell-number" aria-hidden="true">{number}</span>}
              <button type="button" data-hint-target={hint.highlights(cell)} data-crossword-cell={cell} disabled={disabled} tabIndex={selected ? 0 : -1}
                aria-label={`Row ${Math.floor(cell / board.width) + 1}, column ${cell % board.width + 1}${number !== null ? ", number " + number : ""}, ${letter || "empty"}${incorrect.has(cell) ? ", incorrect" : ""}`}
                aria-current={selected ? "true" : undefined} aria-describedby={selected ? describedBy : undefined}
                onFocus={() => {
                  setAnnouncement("");
                  setStored(current => {
                    const previous = current.identity === identity ? current.selection : initialCrosswordSelection(board);
                    const next = selectCrosswordCell(board, previous, cell);
                    return current.identity === identity && next === previous ? current : { identity, selection: next };
                  });
                }}
                onPointerDown={event => { if (event.isPrimary && event.button === 0) event.preventDefault(); }}
                onClick={() => { if (!disabled && !isPuzzleModalOpen()) select(selectCrosswordCell(board, selection, cell, true)); }}>{letter}</button>
              {incorrect.has(cell) && <span class="crossword-error-mark" aria-hidden="true">×</span>}
            </div>;
          })}
        </div>
        </div>
        {entry && <span id={`${clueId}-active`} class="sr-only">{entry.number} {directionLabel(entry.direction)}: {entry.clue}</span>}
        {crossing && <span id={`${clueId}-crossing`} class="sr-only">{crossing.number} {directionLabel(crossing.direction)}: {crossing.clue}</span>}
        <p id={helpId} class="sr-only">Type letters or use the on-screen keyboard to fill the active clue, even before selecting a cell. Filling an empty cell skips existing letters; replacing a letter moves one cell forward. Arrow keys move within the active answer; a perpendicular arrow changes direction without moving. Space changes direction. Enter and Shift+Enter select the next and previous clues. Backspace clears a letter. Choose a clue to change the active entry. Tab moves to the next control.</p>
      </div>
        <aside key={inlineClues ? "inline" : "popup"} class="crossword-clue-list" id={clueListId} aria-label="Clues" ref={clueList} {...(inlineClues ? {} : { popover: "auto" })}>
          {!inlineClues && <header class="crossword-clue-list-header">
            <strong>Clues</strong>
            <button type="button" class="crossword-clue-close" onClick={closeClues}>Close</button>
          </header>}
          <div class="crossword-clue-groups" onKeyDown={inlineClues ? onNavigatorKeyDown : undefined}>
          {groups.map(({ direction, entries }) => <section key={direction} aria-label={directionLabel(direction)}>
            <h3>{directionLabel(direction)}</h3>
            <ul>
              {entries.map(candidate => {
                const active = candidate === entry;
                const intersects = candidate === crossing;
                const filledEntry = candidate.cells.every(cell => progress.letters[cell] !== ".");
                return <li key={candidate.number}>
                  <button id={entryId(candidate)} type="button" disabled={disabled} aria-current={active ? "true" : undefined}
                    class={active ? "active" : undefined}
                    aria-label={`${candidate.number} ${directionLabel(direction)}: ${candidate.clue}${active ? ", active clue" : intersects ? ", intersecting clue" : ""}${filledEntry ? ", filled" : ""}`}
                    onClick={() => {
                      if (disabled || isPuzzleModalOpen()) return;
                      const next = selectCrosswordEntry(board, progress, selection, candidate.number, direction);
                      closeClues();
                      select(next, false, false);
                      announceClue(next);
                    }}>
                    <strong>{candidate.number}</strong><span>{candidate.clue}{filledEntry && <small class="crossword-clue-filled">Filled</small>}</span>
                  </button>
                </li>;
              })}
            </ul>
          </section>)}
          </div>
        </aside>
      <div class="crossword-action-column" data-board-controls>

        {entry && !inlineClues ? <div class="crossword-clue-navigator" ref={clueNavigator} role="group" aria-label="Clue navigation" onKeyDown={onNavigatorKeyDown}>
          <div class="crossword-clue-heading">
            <button type="button" class="crossword-clue-step" aria-label="Previous clue" title="Previous clue"
              disabled={disabled} onClick={() => traverseClue("Shift+Enter")}>‹</button>
            <button type="button" class="crossword-clue-trigger" {...{ popovertarget: clueListId }}
              aria-controls={clueListId} aria-describedby={clueTextId}
              aria-label={`${entry.number} ${directionLabel(entry.direction)}. Browse clues`}
              disabled={disabled} onClick={event => {
                if (disabled || isPuzzleModalOpen()) event.preventDefault();
              }}>
              <strong>{entry.number} {directionLabel(entry.direction)}</strong><span aria-hidden="true">▾</span>
            </button>
            <button type="button" class="crossword-clue-step" aria-label="Next clue" title="Next clue"
              disabled={disabled} onClick={() => traverseClue("Enter")}>›</button>
          </div>
          <p class="crossword-clue-text" id={clueTextId}>{entry.clue}</p>
        </div> : null}
        <div class="sr-only" role="status">{announcement}</div>
        {!solved || completionPhase !== "completed" ? <AlphabeticKeypad label="Crossword on-screen keyboard"
          disabled={disabled || solved} onKey={onScreenKey}
          leadingAction={{ key: " ", label: selection.direction === "across" ? "Down" : "Across",
            ariaLabel: `Switch to ${selection.direction === "across" ? "Down" : "Across"}` }} /> : null}
        <div class="crossword-feedback" role="status">{checked && !solved
          ? incorrect.size ? `${incorrect.size} ${incorrect.size === 1 ? "letter" : "letters"} to review.` : "All entered letters are correct."
          : filled && !solved ? "Grid filled — review your answers." : ""}</div>
        {renderControls(hint.control)}
      </div>
      </div>
    </section>
  );
};
