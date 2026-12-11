import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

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
    expect(source).toContain("applyKey(key, !retainFocus, selection, false)");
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
    expect(source).toContain('if (applyKey(event.shiftKey && event.key === "Enter" ? "Shift+Enter" : event.key, true, { ...selection, cell }))');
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
    const reveal = source.slice(source.indexOf("if (disabled || !activeClueId)"), source.indexOf("const solved"));
    expect(reveal).toContain("revealWithin(list, target)");
    expect(reveal).toContain("revealWithin(root, target)");
    expect(reveal).not.toContain("!large");
    expect(reveal).toContain("observer.observe(root)");
    expect(reveal).toContain("observer.observe(list)");
    expect(reveal).toContain("observer.disconnect()");
    expect(source).toContain('overflow === "auto" || overflow === "scroll"');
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
    expect(effect).toContain("request.identity !== identity || request.selection !== selection");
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
