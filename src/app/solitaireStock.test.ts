import { describe, expect, it } from "vitest";
import type { CardStack, PlayingCard, SolitaireVariation } from "../catalog/types";
import { canSelectFromStack } from "../interactions/cardRules";
import { normalizeSolitaireVariation } from "../games/solitaire/variation";
import { buildFreshSessionForGeneratedPuzzle, buildRuntimeSession } from "./usePuzzleSessions";
import { drawFromStockStacks, getSolitaireStockAction } from "./solitaireStock";
import { autoMoveToFoundationsInStacks, hasLegalSolitaireCardMove, moveSelectedCardToStackInStacks } from "./solitaireMoves";

const makeCard = (code: string): PlayingCard => ({
  suit: "spades",
  rank: "ace",
  code,
  color: "black",
  label: code,
  faceUp: false,
});

const makeFaceUpCard = (code: string, rank: PlayingCard["rank"] = "ace", color: PlayingCard["color"] = "black"): PlayingCard => ({
  ...makeCard(code),
  rank,
  color,
  faceUp: true,
});

const makeStacks = (stockCards: PlayingCard[], wasteCards: PlayingCard[] = []): CardStack[] => [
  {
    id: "stock",
    title: "Stock",
    role: "stock",
    cards: stockCards,
    faceDownCount: stockCards.length,
  },
  {
    id: "waste",
    title: "Waste",
    role: "waste",
    cards: wasteCards,
  },
];

const variation = (overrides: Partial<SolitaireVariation>): SolitaireVariation =>
  normalizeSolitaireVariation({
    drawMode: "draw-1",
    redeals: "unlimited",
    wasteMode: "standard",
    knownSolvable: false,
    ...overrides,
  });

describe("drawFromStockStacks", () => {
  it("draws one card for draw-1", () => {
    const result = drawFromStockStacks(
      makeStacks([makeCard("A♠"), makeCard("2♠"), makeCard("3♠")]),
      { recycleCount: 0, variation: variation({ drawMode: "draw-1" }) },
    );

    expect(result.stacks[0].cards).toHaveLength(2);
    expect(result.stacks[1].cards.map((card) => card.code)).toEqual(["3♠"]);
    expect(result.stacks[1].cards[0].faceUp).toBe(true);
    expect(result.statsDelta).toEqual({ drawCount: 1, moveCount: 1 });
  });

  it("draws up to three cards for draw-3", () => {
    const result = drawFromStockStacks(
      makeStacks([makeCard("A♠"), makeCard("2♠"), makeCard("3♠"), makeCard("4♠")]),
      { recycleCount: 0, variation: variation({ drawMode: "draw-3" }) },
    );

    expect(result.stacks[0].cards.map((card) => card.code)).toEqual(["A♠"]);
    expect(result.stacks[1].cards.map((card) => card.code)).toEqual(["4♠", "3♠", "2♠"]);
    expect(result.stacks[1].cards.every((card) => card.faceUp)).toBe(true);
  });

  it.each(["draw-1", "draw-3"] as const)("preserves stock order across an untouched %s pass and redeal", (drawMode) => {
    const original = makeStacks(["A♠", "2♠", "3♠", "4♠", "5♠", "6♠", "7♠"].map(makeCard));
    const context = { recycleCount: 0, variation: variation({ drawMode }) };
    let stacks = original;

    while (stacks[0].cards.length > 0) {
      stacks = drawFromStockStacks(stacks, context).stacks;
    }

    expect(stacks[1].cards.map((card) => card.code)).toEqual(original[0].cards.map((card) => card.code).reverse());
    const recycled = drawFromStockStacks(stacks, context);
    expect(recycled.stacks).toEqual(original);
    expect(recycled.statsDelta).toEqual({ recycleCount: 1, moveCount: 1 });
  });

  it("blocks redeal after the variation limit is reached", () => {
    const result = drawFromStockStacks(
      makeStacks([], [makeCard("A♠")]),
      { recycleCount: 1, variation: variation({ redeals: 1 }) },
    );

    expect(result.stacks[0].cards).toHaveLength(0);
    expect(result.stacks[1].cards).toHaveLength(1);
    expect(result.message).toBe("Redeal limit reached for this variation.");
    expect(result.statsDelta).toBeUndefined();
  });
});

describe("stock availability", () => {
  it("distinguishes drawing, recycling, and exhausted stock", () => {
    const context = { recycleCount: 1, variation: variation({ redeals: 1 }) };
    expect(getSolitaireStockAction(makeStacks([makeCard("A♠")]), context)).toBe("draw");
    expect(getSolitaireStockAction(makeStacks([], [makeFaceUpCard("A♠")]), context)).toBe("limit");
    expect(getSolitaireStockAction(makeStacks([], [makeFaceUpCard("A♠")]), { ...context, recycleCount: 0 })).toBe("redeal");
    expect(getSolitaireStockAction(makeStacks([]), context)).toBe("empty");
  });
});

describe("Solitaire assistance", () => {
  const foundation = (suit: PlayingCard["suit"], cards: PlayingCard[] = []): CardStack => ({
    id: `foundation-${suit}`, title: suit, role: "foundation", cards,
  });
  const column = (id: string, cards: PlayingCard[]): CardStack => ({ id, title: id, role: "tableau", cards });
  const suitedCard = (suit: PlayingCard["suit"], rank: PlayingCard["rank"]): PlayingCard => ({
    ...makeFaceUpCard(`${rank}-${suit}`, rank, suit === "hearts" || suit === "diamonds" ? "red" : "black"),
    suit,
  });

  it("moves the four of clubs even when the hearts foundation is empty", () => {
    const four = suitedCard("clubs", "4");
    const hidden = { ...suitedCard("hearts", "7"), faceUp: false };
    const piles = [
      foundation("clubs", [suitedCard("clubs", "ace"), suitedCard("clubs", "2"), suitedCard("clubs", "3")]),
      foundation("diamonds", [suitedCard("diamonds", "ace"), suitedCard("diamonds", "2"), suitedCard("diamonds", "3")]),
      foundation("hearts"),
      foundation("spades", [suitedCard("spades", "ace"), suitedCard("spades", "2")]),
      column("tableau-7", [hidden, four]),
    ];
    const result = autoMoveToFoundationsInStacks(piles);
    expect(result.moveCountDelta).toBe(1);
    expect(result.autoMoveCountDelta).toBe(1);
    expect(result.stacks[0].cards.slice(-1)).toEqual([four]);
    expect(result.stacks[4].cards).toEqual([{ ...hidden, faceUp: true }]);
    expect(piles[4].cards).toEqual([hidden, four]);
    expect(autoMoveToFoundationsInStacks(result.stacks).stacks).toBe(result.stacks);
  });

  it("honors the visibility and selection rules of each waste variation", () => {
    const ace = suitedCard("spades", "ace");
    const blocker = suitedCard("clubs", "9");
    const hidden = suitedCard("hearts", "ace");
    const stock = makeStacks([{ ...suitedCard("clubs", "king"), faceUp: false }])[0];
    const piles = [
      stock,
      makeStacks([], [hidden, ace, blocker, suitedCard("diamonds", "8")])[1],
      foundation("spades"), foundation("hearts"),
    ];
    const standard = variation({ drawMode: "draw-3", wasteMode: "standard" });
    expect(autoMoveToFoundationsInStacks(piles, standard).stacks).toBe(piles);

    const relaxed = variation({ drawMode: "draw-3", wasteMode: "relaxed" });
    const result = autoMoveToFoundationsInStacks(piles, relaxed);
    // The ace of hearts becomes visible only after moving the ace of spades.
    expect(result.moveCountDelta).toBe(2);
    expect(result.stacks[0]).toBe(stock);
    expect(result.stacks[1].cards).toEqual([blocker, suitedCard("diamonds", "8")]);
    expect(result.stacks[2].cards).toEqual([ace]);
    expect(result.stacks[3].cards).toEqual([hidden]);
  });

  it("does not move face-down, covered, wrong-suit, or out-of-sequence cards", () => {
    const piles = [
      foundation("spades", [suitedCard("spades", "ace")]),
      foundation("clubs"),
      column("tableau-1", [{ ...suitedCard("spades", "2"), faceUp: false }]),
      column("tableau-2", [suitedCard("clubs", "2"), suitedCard("spades", "3")]),
      column("tableau-3", [suitedCard("clubs", "3")]),
    ];
    expect(autoMoveToFoundationsInStacks(piles).stacks).toBe(piles);
  });

  it("moves aces and twos automatically, including a newly revealed card", () => {
    const two = { ...suitedCard("spades", "2"), faceUp: false };
    const ace = suitedCard("spades", "ace");
    const result = autoMoveToFoundationsInStacks([foundation("spades"), column("tableau-1", [two, ace])]);
    expect(result.stacks[0].cards.map((card) => card.rank)).toEqual(["ace", "2"]);
    expect(result.moveCountDelta).toBe(2);
    expect(result.stacks[1].cards).toEqual([]);
  });

  it("recognizes immediate dead ends without confusing them with legal reversals or relaxed waste moves", () => {
    const seven = suitedCard("spades", "7");
    const eight = suitedCard("hearts", "8");
    const piles = [column("tableau-1", [seven]), column("tableau-2", [suitedCard("clubs", "7")])];
    expect(hasLegalSolitaireCardMove(piles)).toBe(false);
    expect(hasLegalSolitaireCardMove([column("tableau-2", [eight]), foundation("spades", [seven])])).toBe(true);
    const waste = makeStacks([], [seven, suitedCard("clubs", "9")])[1];
    const withWaste = [column("tableau-2", [eight]), waste];
    expect(hasLegalSolitaireCardMove(withWaste, variation({ drawMode: "draw-3" }))).toBe(false);
    expect(hasLegalSolitaireCardMove(withWaste, variation({ drawMode: "draw-3", wasteMode: "relaxed" }))).toBe(true);
  });
});

describe("waste mode", () => {
  it("keeps standard waste restricted to the top card", () => {
    const waste = makeStacks([], [makeFaceUpCard("A♠"), makeFaceUpCard("2♠"), makeFaceUpCard("3♠")])[1];
    const rules = variation({ drawMode: "draw-3", wasteMode: "standard" });

    expect(canSelectFromStack(waste, 0, rules)).toBe(false);
    expect(canSelectFromStack(waste, 1, rules)).toBe(false);
    expect(canSelectFromStack(waste, 2, rules)).toBe(true);
  });

  it("allows relaxed waste to move any visible waste card without moving the cards above it", () => {
    const stacks: CardStack[] = [
      ...makeStacks([], [makeFaceUpCard("A♠"), makeFaceUpCard("2♠", "2"), makeFaceUpCard("3♠", "3")]),
      {
        id: "foundation-spades",
        title: "♠ Foundation",
        role: "foundation",
        cards: [],
      },
    ];
    const rules = variation({ drawMode: "draw-3", wasteMode: "relaxed" });

    const result = moveSelectedCardToStackInStacks(stacks, { stackId: "waste", cardIndex: 0 }, "foundation-spades", rules);

    expect(result.didMove).toBe(true);
    expect(result.stacks[1].cards.map((card) => card.code)).toEqual(["2♠", "3♠"]);
    expect(result.stacks[2].cards.map((card) => card.code)).toEqual(["A♠"]);
  });
});

describe("Solitaire variation session integration", () => {
  it("keeps variation metadata authoritative on the generated puzzle", () => {
    const solitaireVariation = variation({ drawMode: "draw-3", redeals: 1, wasteMode: "relaxed" });
    const puzzle = {
      kind: "cards" as const,
      id: "klondike-test",
      puzzleId: "klondike-solitaire" as const,
      title: "Klondike Solitaire",
      seed: "seed",
      width: 7,
      height: 7,
      checksum: "checksum",
      createdAt: "2026-06-24T00:00:00.000Z",
      stacks: makeStacks([makeCard("A♠")]),
      solitaireVariation,
    };

    const freshSession = buildFreshSessionForGeneratedPuzzle(puzzle);
    expect(freshSession.kind).toBe("cards");
    if (freshSession.kind !== "cards") return;

    const runtimeSession = buildRuntimeSession({
      puzzle: freshSession.puzzle,
      cardStacks: freshSession.progress.cardStacks,
      selectedCard: freshSession.progress.selectedCard,
      solitaireStats: freshSession.progress.solitaireStats,
      solitaireUndoStack: freshSession.progress.undoStack,
      solitaireRedoStack: freshSession.progress.redoStack,
      gridCells: null,
      selectedGridCell: null,
    });

    expect(runtimeSession.kind).toBe("cards");
    expect(freshSession.puzzle.solitaireVariation).toEqual(solitaireVariation);
    if (runtimeSession.kind !== "cards") return;
    expect(runtimeSession.puzzle.solitaireVariation).toEqual(solitaireVariation);
  });
});
