import type { CardStack, SolitaireVariation } from "../catalog/types";
import { defaultSolitaireVariation, normalizeSolitaireVariation } from "../games/solitaire/variation";

export type SolitaireStackUpdate = {
  stacks: CardStack[];
  message: string;
};

export type SolitaireStockStatsDelta = {
  drawCount?: number;
  recycleCount?: number;
  moveCount?: number;
};

export type SolitaireStockContext = {
  recycleCount: number;
  variation?: SolitaireVariation;
};

export type DrawFromStockResult = SolitaireStackUpdate & {
  statsDelta?: SolitaireStockStatsDelta;
};

export type SolitaireStockAction = "draw" | "redeal" | "empty" | "limit" | "missing";

export const getSolitaireStockAction = (
  stacks: CardStack[],
  { recycleCount, variation = defaultSolitaireVariation }: SolitaireStockContext,
): SolitaireStockAction => {
  const stock = stacks.find((stack) => stack.role === "stock");
  const waste = stacks.find((stack) => stack.role === "waste");
  if (!stock || !waste) return "missing";
  if (stock.cards.length > 0) return "draw";
  if (waste.cards.length === 0) return "empty";
  const { redeals } = normalizeSolitaireVariation(variation);
  return redeals === "unlimited" || recycleCount < redeals ? "redeal" : "limit";
};

const pluralizeCards = (count: number) => (count === 1 ? "card" : "cards");

export const drawFromStockStacks = (
  stacks: CardStack[],
  { recycleCount, variation = defaultSolitaireVariation }: SolitaireStockContext,
): DrawFromStockResult => {
  const normalizedVariation = normalizeSolitaireVariation(variation);
  const stockIndex = stacks.findIndex((stack) => stack.role === "stock");
  const wasteIndex = stacks.findIndex((stack) => stack.role === "waste");
  const stock = stacks[stockIndex];
  const waste = stacks[wasteIndex];

  if (!stock || !waste) {
    return { stacks, message: "Solitaire stock or waste stack is missing." };
  }

  const action = getSolitaireStockAction(stacks, { recycleCount, variation: normalizedVariation });

  if (action === "draw") {
    const drawCount = normalizedVariation.drawMode === "draw-3" ? Math.min(3, stock.cards.length) : 1;
    const drawnCards = stock.cards.slice(-drawCount).reverse().map((card) => ({ ...card, faceUp: true }));
    const nextStacks = [...stacks];

    nextStacks[stockIndex] = {
      ...stock,
      cards: stock.cards.slice(0, -drawCount),
      faceDownCount: stock.cards.length - drawCount,
    };
    nextStacks[wasteIndex] = { ...waste, cards: [...waste.cards, ...drawnCards] };

    return {
      stacks: nextStacks,
      message:
        drawCount === 1
          ? `Drew ${drawnCards[0].label} to waste.`
          : `Drew ${drawCount} ${pluralizeCards(drawCount)} to waste.`,
      statsDelta: { drawCount: 1, moveCount: 1 },
    };
  }

  if (action === "empty") {
    return { stacks, message: "Stock and waste are both empty." };
  }

  if (action === "limit") {
    return { stacks, message: "Redeal limit reached for this variation." };
  }

  const recycledCards = waste.cards.map((card) => ({ ...card, faceUp: false })).reverse();
  const nextStacks = [...stacks];

  nextStacks[stockIndex] = { ...stock, cards: recycledCards, faceDownCount: recycledCards.length };
  nextStacks[wasteIndex] = { ...waste, cards: [] };

  return {
    stacks: nextStacks,
    message: "Recycled waste back into the stock.",
    statsDelta: { recycleCount: 1, moveCount: 1 },
  };
};
