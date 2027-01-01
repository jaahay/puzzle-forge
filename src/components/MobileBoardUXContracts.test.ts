import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("mobile board composition", () => {
  it("fits all seven Solitaire tableau columns without required horizontal scrolling", () => {
    const css = read("../site/solitaire.css");
    expect(css).toMatch(/\.card-board-top-row,\s*\.tableau-row\s*\{\s*grid-template-columns: repeat\(7, minmax\(0, 1fr\)\);/);
    expect(css).toMatch(/\.stock-row\s*\{[^}]*grid-column: span 3;/);
    expect(css).toMatch(/\.foundation-row\s*\{[^}]*grid-column: span 4;/);
    expect(css).toMatch(/\.waste\s*\{[^}]*grid-column: span 2;/);
    expect(css).not.toContain("overflow-x: auto;");
  });

  it("uses the available mobile width and compacts hidden cards without clipping tall stacks", () => {
    const workspace = read("./SolitaireWorkspace.tsx");
    const css = read("../site/solitaire.css");
    expect(workspace).toContain("puzzle-panel solitaire-board-panel");
    expect(css).toMatch(/\.solitaire-workspace \.solitaire-board-panel\s*\{[^}]*padding: 0;[^}]*overflow: visible;/);
    expect(css).toMatch(/\.tableau \.playing-card\.face-down \+ \.playing-card\s*\{[^}]*var\(--tableau-hidden-step\)/);
    expect(css).toContain("--tableau-hidden-step: 0.65rem;");
    expect(css).toMatch(/@media \(orientation: landscape\) and \(max-height: 32rem\)\s*\{\s*\.solitaire-workspace \.cards-layout\s*\{[^}]*width: min\(100%, clamp\(23rem, 125dvh, 39rem\)\);/);
  });

  it("keeps the completion controls below the cards and omits the live move counter", () => {
    const board = read("./CardPuzzlePreview.tsx");
    const workspace = read("./SolitaireWorkspace.tsx");
    expect(workspace).toContain("gameplay={solitairePuzzle && cardStacks ? (");
    expect(workspace).toContain('class="gameplay-control-stack"');
    expect(workspace).toContain("{actionControls}");
    expect(board).not.toContain("stats.moveCount");
    expect(board).not.toContain("toolbar");
    expect(board).not.toContain("footer");
  });

  it("keeps Solitaire actions adjacent to the bounded tableau and reserves feedback space", () => {
    const board = read("./CardPuzzlePreview.tsx");
    const workspace = read("./SolitaireWorkspace.tsx");
    const css = read("../site/solitaire.css");
    expect(board.indexOf('class="solitaire-board-header"')).toBeLessThan(board.indexOf('class="solitaire-tableau-scroll"'));
    expect(workspace).toContain("status={!isPlaying &&");
    expect(workspace).toContain('class="solitaire-feedback" role="status" aria-atomic="true"');
    expect(css).toMatch(/\.solitaire-feedback\s*\{[^}]*block-size: 2\.5rem;/);
    expect(css).toMatch(/\.solitaire-playing:not\(\.is-immersive\) > \.workspace-layout-gameplay\s*\{[^}]*position: sticky;[^}]*bottom: 0;/);
    expect(css).toMatch(/\.solitaire-playing\.is-immersive\s*\{[^}]*grid-template-rows: auto minmax\(12rem, max-content\) auto;/);
    expect(css).not.toMatch(/\.solitaire-playing\.is-immersive\s*\{[^}]*align-content:/);
    expect(read("../site/immersive.css")).toMatch(/\.puzzle-workspace-layout\.is-immersive\s*\{[^}]*align-content: safe center;/);
    expect(css).toMatch(/\.solitaire-playing\.is-immersive \.cards-layout\s*\{[^}]*grid-template-rows: auto minmax\(0, 1fr\);/);
    expect(css).toMatch(/\.solitaire-playing\.is-immersive \.solitaire-tableau-scroll\s*\{[^}]*overflow-y: auto;/);
  });

  it("uses the same primary and secondary action row for Sudoku and Solitaire", () => {
    for (const workspace of [read("./SudokuWorkspace.tsx"), read("./SolitaireWorkspace.tsx")]) {
      expect(workspace).toContain('class="gameplay-primary-secondary-actions"');
      expect(workspace).toContain('class="gameplay-primary-action"');
      expect(workspace).toContain('class="gameplay-secondary-action"');
    }
    const css = read("../site/workspace-hierarchy.css");
    expect(css).toMatch(/\.gameplay-primary-secondary-actions\s*\{[^}]*align-items: stretch;/);
    expect(css).toMatch(/\.gameplay-primary-secondary-actions \.gameplay-primary-action\s*\{[^}]*background: linear-gradient\(180deg, #bae6fd, #7dd3fc\);/);
    expect(css).toMatch(/\.gameplay-primary-secondary-actions \.gameplay-secondary-action\s*\{[^}]*background: linear-gradient\(180deg, #365f8c, #254569\);/);
    expect(css.slice(css.indexOf("@media (max-width: 700px)"))).toMatch(/\.gameplay-primary-secondary-actions button,\s*\.nonogram-current-actions button\s*\{[^}]*flex: 1 1 0;[^}]*min-width: 0;/);
  });

  it("uses the configured Word Guess column count and exposes consistency outside analysis", () => {
    const source = read("./WordGuessGame.tsx");
    const css = read("../site/word-guess.css");
    expect(source).toContain('"--word-guess-columns": puzzle.width');
    expect(css).toContain("grid-template-columns: repeat(var(--word-guess-columns), minmax(0, 1fr));");
    expect(css).toMatch(/\.word-guess-workspace \.workspace-layout-board\s*\{[^}]*width: min\(100%, 50rem\);/);
    expect(css).toMatch(/\.word-guess-board-shell\s*\{[^}]*container-type: inline-size;/);
    expect(css).toContain("--row-height: min(var(--word-guess-tile-size),");
    expect(css).toContain("height: var(--row-height);");
    expect(css).toContain("calc(var(--row-height) * 0.5)");
    expect(source).toContain('isNext ? "Empty, next letter" : "Empty"');
    expect(source.indexOf('class="word-guess-consistency-option"')).toBeLessThan(source.indexOf('class="word-guess-analysis-details"'));
  });

  it("uses one visible Submit path, including touch-capable desktops", () => {
    const source = read("./WordGuessGame.tsx");
    const css = read("../site/word-guess.css");
    const keypad = read("../site/alphabetic-keypad.css");
    const desktop = "@media (min-width: 701px) and (pointer: fine) and (hover: hover)";
    const touch = "@media (any-pointer: coarse)";
    expect(source).toContain('leadingAction={{ label: "Submit", key: "Enter" }}');
    expect(source).toContain('class="word-guess-submit"');
    expect(source).toContain('class="word-guess-letter-reference"');
    expect(css).toMatch(/\.word-guess-letter-reference\s*\{\s*display: none;/);
    expect(css.slice(css.indexOf(desktop), css.indexOf(touch))).toContain(".word-guess-letter-reference { display: grid; }");
    expect(css.slice(css.indexOf(touch))).toContain(".word-guess-letter-reference { display: none; }");
    expect(css).toMatch(/\.word-guess-actions \.word-guess-submit\s*\{\s*display: none;/);
    expect(css.slice(css.indexOf(desktop), css.indexOf(touch))).toContain(".word-guess-actions .word-guess-submit { display: inline-flex; }");
    expect(css.slice(css.indexOf(touch))).toContain(".word-guess-actions .word-guess-submit { display: none; }");
    expect(keypad.slice(keypad.indexOf(desktop), keypad.indexOf(touch))).toContain(".alphabetic-keypad { display: none; }");
    expect(keypad.slice(keypad.indexOf(touch))).toContain(".alphabetic-keypad { display: grid; }");
  });
});
