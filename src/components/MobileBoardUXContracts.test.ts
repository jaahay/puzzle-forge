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

  it("uses the configured Word Guess column count and exposes consistency outside analysis", () => {
    const source = read("./WordGuessGame.tsx");
    const css = read("../site/word-guess.css");
    expect(source).toContain('"--word-guess-columns": puzzle.width');
    expect(css).toContain("grid-template-columns: repeat(var(--word-guess-columns), minmax(0, 1fr));");
    expect(css).toMatch(/\.word-guess-workspace \.workspace-layout-board\s*\{[^}]*width: min\(100%, 50rem\);/);
    expect(css).toMatch(/\.word-guess-board-shell\s*\{[^}]*container-type: inline-size;/);
    expect(css).toContain("calc(var(--word-guess-tile-size) * 0.5)");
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
