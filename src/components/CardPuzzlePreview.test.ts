import { describe, expect, it } from "vitest";
import { isRepeatedCardClick } from "./CardPuzzlePreview";
import type { CardStack } from "../catalog/types";

const board: CardStack[] = [];
const first = { board, stackId: "tableau-1", cardIndex: 0, code: "A♠", clickedAt: 100 };
const selection = { stackId: first.stackId, cardIndex: first.cardIndex };

describe("Solitaire repeated card taps", () => {
  it("allows an unhurried second tap within 600ms", () => {
    expect(isRepeatedCardClick(first, { ...first, clickedAt: 550 }, selection)).toBe(true);
    expect(isRepeatedCardClick(first, { ...first, clickedAt: 700 }, selection)).toBe(true);
    expect(isRepeatedCardClick(first, { ...first, clickedAt: 701 }, selection)).toBe(false);
  });

  it("rejects a tap from before a move, reset or restored history state", () => {
    expect(isRepeatedCardClick(first, { ...first, board: [...board], clickedAt: 300 }, selection)).toBe(false);
  });

  it("requires the same selected card and two pointer activations", () => {
    const second = { ...first, clickedAt: 300 };
    expect(isRepeatedCardClick(null, second, selection)).toBe(false);
    expect(isRepeatedCardClick(first, null, selection)).toBe(false);
    expect(isRepeatedCardClick(first, second, null)).toBe(false);
    expect(isRepeatedCardClick(first, second, { ...selection, cardIndex: 1 })).toBe(false);
    expect(isRepeatedCardClick(first, { ...second, stackId: "waste" }, selection)).toBe(false);
    expect(isRepeatedCardClick(first, { ...second, cardIndex: 1 }, selection)).toBe(false);
    expect(isRepeatedCardClick(first, { ...second, code: "2♠" }, selection)).toBe(false);
  });
});
