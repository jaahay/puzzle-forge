import { describe, expect, it } from "vitest";
import { alphabeticKeyRows, nextAlphabeticKey } from "./AlphabeticKeypad";

describe("alphabetic keypad navigation", () => {
  it("provides the alphabet once plus optional action and deletion", () => {
    expect(alphabeticKeyRows("Enter").flat().filter(key => /^[A-Z]$/.test(key)).sort().join("")).toBe("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
    expect(alphabeticKeyRows("Enter")[2]).toEqual(["Enter", ..."ZXCVBNM", "Backspace"]);
    expect(alphabeticKeyRows()[2]).toEqual([..."ZXCVBNM", "Backspace"]);
  });

  it("traverses rows, respects boundaries and leaves ordinary activation alone", () => {
    const rows = alphabeticKeyRows("Enter");
    expect(nextAlphabeticKey(rows, "Q", "ArrowLeft")).toBe("Q");
    expect(nextAlphabeticKey(rows, "P", "ArrowRight")).toBe("A");
    expect(nextAlphabeticKey(rows, "Q", "ArrowDown")).toBe("A");
    expect(nextAlphabeticKey(rows, "A", "ArrowDown")).toBe("Enter");
    expect(nextAlphabeticKey(rows, "Backspace", "ArrowRight")).toBe("Backspace");
    expect(nextAlphabeticKey(rows, "G", "Home")).toBe("Q");
    expect(nextAlphabeticKey(rows, "G", "End")).toBe("Backspace");
    expect(nextAlphabeticKey(rows, "G", "Enter")).toBeNull();
    expect(nextAlphabeticKey(rows, "G", "Tab")).toBeNull();
  });
});
