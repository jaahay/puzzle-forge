import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isCrosswordNavigatorInput, revealWithin } from "./CrosswordBoard";

const source = readFileSync(new URL("./CrosswordBoard.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../site/crossword.css", import.meta.url), "utf8");

describe("Crossword keyboard workspace ownership", () => {
  it("hands off only the committed Crossword catalog focus to a non-editable board", () => {
    const handoff = source.slice(source.indexOf("// A committed catalog choice"), source.indexOf("const clueId"));
    expect(handoff).toContain("useLayoutEffect(");
    expect(handoff).toContain("if (disabled || isPuzzleModalOpen()) return");
    expect(handoff).toContain("document.activeElement");
    expect(handoff).toContain("focused instanceof HTMLSelectElement");
    expect(handoff).toContain('focused.value === "crossword"');
    expect(handoff).toContain('focused.closest("#puzzle-catalog")');
    expect(handoff).toContain("grid.current?.focus({ preventScroll: true })");
    expect(handoff).toContain("[disabled, identity]");
    expect(source).toContain('class="crossword-grid" ref={grid} tabIndex={-1} role="group"');
    expect(handoff).not.toContain("querySelector");
  });

  it("uses non-text cells and the shared alphabetic keypad", () => {
    expect(source).not.toContain("<input");
    expect(source).toContain('<button type="button" data-crossword-cell={cell}');
    expect(source).toContain("<AlphabeticKeypad");
    expect(source).toContain("applyKey(key, !retainFocus, selection, false, true)");
    expect(source).toContain('!solved || completionPhase !== "completed"');
    expect(styles).toContain("(max-height: 48rem) and (any-pointer: coarse)");
  });

  it("accepts letters before cell focus through the same transition as focused input", () => {
    const pageHandler = source.slice(source.indexOf("const onPageKeyDown"), source.indexOf("const onGridKeyDown"));
    expect(pageHandler).toContain("/^[a-zA-Z]$/.test(event.key)");
    expect(pageHandler).toContain("shouldHandlePuzzleShortcut(event, {");
    expect(pageHandler).toContain("modalOpen: isPuzzleModalOpen()");
    expect(pageHandler).not.toContain("boardCellSelector");
    expect(pageHandler).toContain("if (applyKey(event.key)) event.preventDefault()");
    expect(source).toContain("if (disabled || solved) return;");
    expect(pageHandler).toContain('document.addEventListener("keydown", onPageKeyDown)');
    expect(pageHandler).toContain('document.removeEventListener("keydown", onPageKeyDown)');
    expect(source).toContain('if (applyKey(event.shiftKey && event.key === "Enter" ? "Shift+Enter" : event.key, true, selection))');
    expect(source).toContain("event.stopPropagation()");
  });

  it("derives entry highlighting and direction activation from the same selection", () => {
    expect(source).toContain("entry?.cells.includes(cell)");
    expect(source).toContain('inEntry ? " active-entry" : ""');
    expect(source).toContain("selectCrosswordCell(board, selection, cell, true)");
    expect(source).toContain('leadingAction={{ key: " "');
    expect(styles).toContain(".crossword-cell.active-entry");
    expect(styles).toContain(".crossword-cell.selected");
    expect(styles).not.toContain(".crossword-cell.selected::after");
  });
  it("reveals the active clue within both responsive scroll surfaces", () => {
    const reveal = source.slice(source.indexOf("if (!root || disabled || !activeClueId)"), source.indexOf("// Complete explicit selection requests"));
    expect(reveal).toContain("revealWithin(list, target)");
    expect(reveal).toContain("revealWithin(root, target)");
    expect(reveal).not.toContain("!large");
    expect(reveal).toContain("observer.disconnect()");
  });

  it("keeps clue navigation separate from page scrolling and focus transfer", () => {
    expect(source).toContain('onClick={() => traverseClue("Shift+Enter")}');
    expect(source).toContain('onClick={() => traverseClue("Enter")}');
    const traverse = source.slice(source.indexOf("const traverseClue"), source.indexOf("const onNavigatorKeyDown"));
    expect(traverse).toContain("applyKey(key, false, selection, false)");
    expect(traverse).toContain("announceClue(action.selection)");
    expect(source).toContain("select(next, false, false)");
  });

  it("uses native popover disclosure, separate readable text and independent cell descriptions", () => {
    expect(source).toContain("popovertarget: clueListId");
    expect(source).toContain('popover: "auto"');
    expect(source).toContain('id={`${clueId}-active`} class="sr-only"');
    expect(source).toContain('id={`${clueId}-crossing`} class="sr-only"');
    expect(source).toContain('<p class="crossword-clue-text" id={clueTextId}>{entry.clue}</p>');
    expect(source).toContain("aria-describedby={clueTextId}");
    const readingStyle = styles.slice(styles.indexOf(".crossword-clue-text {"), styles.indexOf(".crossword-clue-filled {"));
    expect(readingStyle).toContain("white-space: normal");
    expect(readingStyle).toContain("overflow-wrap: anywhere");
    expect(readingStyle).not.toContain("overflow-y:");
    expect(readingStyle).not.toMatch(/\n\s*(?:max-)?block-size:/);
    expect(styles).toContain(".crossword-clue-list:popover-open");
    expect(styles).not.toContain(".clues-open");
  });

  it("dismisses the native picker after focus leaves both clue surfaces without transferring focus", () => {
    const dismissal = source.slice(source.indexOf("const dismissOnFocus"), source.indexOf("const pendingSelection"));
    expect(source).toContain('class="crossword-clue-navigator" ref={clueNavigator}');
    expect(dismissal).toContain('list?.matches(":popover-open")');
    expect(dismissal).toContain("!clueNavigator.current?.contains(target) && !list.contains(target)");
    expect(dismissal).toContain("list.hidePopover()");
    expect(dismissal).toContain('document.addEventListener("focusin", dismissOnFocus)');
    expect(dismissal).toContain('document.removeEventListener("focusin", dismissOnFocus)');
    expect(dismissal).not.toContain(".focus(");
    expect(dismissal).not.toContain("scrollIntoView");
  });

  it("accepts editing keys without consuming the navigator's native activation or scroll keys", () => {
    for (const key of ["a", "Z", "Backspace", "Delete"]) expect(isCrosswordNavigatorInput(key)).toBe(true);
    for (const key of ["Enter", " ", "Tab", "Escape", "ArrowLeft", "ArrowDown", "Home", "End", "ß"]) {
      expect(isCrosswordNavigatorInput(key)).toBe(false);
    }
  });

  it("routes keyboard input from the focused board and its letter cells through one handler", () => {
    const handler = source.slice(source.indexOf("const onGridKeyDown"), source.indexOf("const onScreenKey"));
    expect(source).toContain("data-workspace-play-focus onKeyDown={onGridKeyDown}");
    expect(handler).toContain("target === event.currentTarget ? selection.cell");
    expect(handler).toContain("target instanceof HTMLButtonElement ? Number(target.dataset.crosswordCell)");
    expect(handler).toContain("if (!Number.isInteger(cell)) return");
    expect(handler).toContain("event.stopPropagation()");
  });

  it("commits selection before moving focus and discards stale requests", () => {
    const effect = source.slice(source.indexOf("// Complete explicit selection requests"), source.indexOf("const solved"));
    const select = source.slice(source.indexOf("const select ="), source.indexOf("const applyKey ="));
    expect(effect).toContain("useLayoutEffect(");
    expect(effect).toContain("pendingSelection.current = null");
    expect(effect).toContain("pending?.identity === identity && pending.selection === selection");
    expect(effect).toContain("document.activeElement === request.origin");
    expect(effect).toContain("target.focus({ preventScroll: true })");
    expect(select.indexOf("pendingSelection.current = {")).toBeLessThan(select.indexOf("setStored({ identity, selection: next })"));
    expect(select).not.toContain(".focus(");
    expect(source).toContain("aria-describedby={selected ? describedBy : undefined}");
  });

  it("announces changed direction when cell focus remains unchanged", () => {
    expect(source).toContain("document.activeElement === target");
    expect(source).toContain("next.cell === selection.cell && next.direction !== selection.direction");
    expect(source).toContain("changedInPlace ? activeCrosswordEntry(board, next)");
    expect(source).toContain('role="status">{announcement}');
  });
});

describe("Crossword selection reveal geometry", () => {
  afterEach(() => vi.unstubAllGlobals());

  const fixture = (overflowX = "auto", overflowY = "auto") => {
    const viewport = {
      clientWidth: 100, clientHeight: 80, clientLeft: 2, clientTop: 2,
      scrollWidth: 300, scrollHeight: 300, scrollLeft: 50, scrollTop: 50,
      getBoundingClientRect: () => ({ left: 10, top: 20 }),
    };
    vi.stubGlobal("getComputedStyle", () => ({ overflowX, overflowY }));
    const reveal = (left: number, top: number, width: number, height: number) => {
      const target = { getBoundingClientRect: () => ({ left, top, right: left + width, bottom: top + height, width, height }) };
      revealWithin(viewport as unknown as HTMLElement, target as unknown as HTMLElement);
      return [viewport.scrollLeft, viewport.scrollTop];
    };
    return { viewport, reveal };
  };

  it("leaves an already visible target alone", () => {
    expect(fixture().reveal(20, 30, 20, 20)).toEqual([50, 50]);
  });

  it("reveals only the clipped portion on each scrollable axis", () => {
    expect(fixture().reveal(100, 90, 20, 30)).toEqual([58, 68]);
    expect(fixture().reveal(5, 10, 20, 20)).toEqual([43, 38]);
  });

  it("does not scroll a non-scrollable axis or an element without overflow", () => {
    expect(fixture("hidden", "auto").reveal(100, 90, 20, 30)).toEqual([50, 68]);
    const { viewport, reveal } = fixture();
    viewport.scrollWidth = viewport.clientWidth;
    viewport.scrollHeight = viewport.clientHeight;
    expect(reveal(100, 90, 20, 30)).toEqual([50, 50]);
  });

  it("reveals the beginning of a clue taller than its viewport", () => {
    expect(fixture().reveal(20, 40, 20, 100)).toEqual([50, 68]);
    expect(fixture().reveal(20, 10, 20, 100)).toEqual([50, 38]);
  });
});
