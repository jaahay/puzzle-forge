import type { CardStack } from "../catalog/types";
import {
  canMoveToFoundation,
  canMoveToTableau,
  canSelectWasteCard,
  canSelectFromStack,
  findFoundationIndexForCard,
  getVisibleWasteStartIndex,
  isTableauRun,
  revealTopTableauCard,
  type CardSelection,
  type CardSelectionRules,
} from "../interactions/cardRules";
import type { SolitaireStackUpdate } from "./solitaireStock";

export type SolitaireMoveResult = SolitaireStackUpdate & {
  didMove?: boolean;
  moveCountDelta?: number;
  autoMoveCountDelta?: number;
};

const getMovingCards = (source: CardStack, cardIndex: number, rules: CardSelectionRules) => {
  if (source.role === "waste" && rules.wasteMode === "relaxed") {
    return source.cards.slice(cardIndex, cardIndex + 1);
  }

  return source.cards.slice(cardIndex);
};

const removeMovingCards = (source: CardStack, cardIndex: number, rules: CardSelectionRules) => {
  if (source.role === "waste" && rules.wasteMode === "relaxed") {
    return source.cards.filter((_, index) => index !== cardIndex);
  }

  return source.cards.slice(0, cardIndex);
};

const canMoveFromWasteOrFoundation = (source: CardStack, cardIndex: number, rules: CardSelectionRules) => {
  if (source.role === "waste") {
    return canSelectWasteCard(source, cardIndex, rules);
  }

  if (source.role === "foundation") {
    return cardIndex === source.cards.length - 1;
  }

  return true;
};

// Only tests immediate legal moves. It cannot distinguish cycles or
// determine whether a shuffled deal is winnable.
export const hasLegalSolitaireCardMove = (stacks: CardStack[], rules: CardSelectionRules = {}): boolean =>
  stacks.some((source) => source.cards.some((card, cardIndex) => {
    if (!canSelectFromStack(source, cardIndex, rules)) return false;
    const movingCount = source.role === "tableau" ? source.cards.length - cardIndex : 1;
    return stacks.some((target) => target.id !== source.id && (
      (target.role === "tableau" && canMoveToTableau(card, target)) ||
      (target.role === "foundation" && movingCount === 1 && canMoveToFoundation(card, target))
    ));
  }));

export const moveSelectedCardToStackInStacks = (
  stacks: CardStack[],
  selectedCard: CardSelection,
  targetStackId: string,
  rules: CardSelectionRules = {},
): SolitaireMoveResult => {
  const sourceIndex = stacks.findIndex((stack) => stack.id === selectedCard.stackId);
  const targetIndex = stacks.findIndex((stack) => stack.id === targetStackId);
  const source = stacks[sourceIndex];
  const targetStack = stacks[targetIndex];

  if (!source || !targetStack) {
    return { stacks, message: "Selected source or destination stack no longer exists." };
  }

  if (source.id === targetStack.id) {
    return { stacks, message: "Card selection cleared." };
  }

  const movingCards = getMovingCards(source, selectedCard.cardIndex, rules);
  const movingCard = movingCards[0];

  if (source.role === "stock" || !movingCard?.faceUp) {
    return { stacks, message: "Only face-up cards can be moved." };
  }

  if ((source.role === "waste" || source.role === "foundation") && !canMoveFromWasteOrFoundation(source, selectedCard.cardIndex, rules)) {
    return { stacks, message: source.role === "waste" ? "Only visible waste cards can move." : "Only a top foundation card can move." };
  }

  if (source.role === "tableau" && !isTableauRun(source, selectedCard.cardIndex)) {
    return { stacks, message: "Tableau moves must be descending, alternating-color runs." };
  }

  if (targetStack.role === "foundation" && (movingCards.length !== 1 || !canMoveToFoundation(movingCard, targetStack))) {
    return { stacks, message: `${movingCard.code} cannot move to ${targetStack.title}.` };
  }

  if (targetStack.role === "tableau" && !canMoveToTableau(movingCard, targetStack)) {
    return { stacks, message: `${movingCard.code} cannot move to ${targetStack.title}.` };
  }

  if (targetStack.role !== "foundation" && targetStack.role !== "tableau") {
    return { stacks, message: "Cards can move only to foundations or tableau columns." };
  }

  const nextStacks = [...stacks];
  const nextSourceCards = removeMovingCards(source, selectedCard.cardIndex, rules);
  const nextSource = revealTopTableauCard({ ...source, cards: nextSourceCards });
  const nextTarget = { ...targetStack, cards: [...targetStack.cards, ...movingCards] };

  nextStacks[sourceIndex] = nextSource;
  nextStacks[targetIndex] = nextTarget;

  return {
    stacks: nextStacks,
    message: `Moved ${movingCard.code} to ${targetStack.title}.`,
    didMove: true,
    moveCountDelta: 1,
  };
};

export const moveSingleCardToFoundationInStacks = (
  stacks: CardStack[],
  stack: CardStack,
  cardIndex: number,
  rules: CardSelectionRules = {},
): SolitaireMoveResult => {
  const sourceIndex = stacks.findIndex((candidate) => candidate.id === stack.id);
  const source = stacks[sourceIndex];

  if (!source) {
    return { stacks, message: "Selected source stack no longer exists." };
  }

  if (source.role !== "waste" && source.role !== "tableau") {
    return { stacks, message: "Only waste or tableau cards can move directly to foundations." };
  }

  if (source.role === "waste" && !canMoveFromWasteOrFoundation(source, cardIndex, rules)) {
    return { stacks, message: "Only visible waste cards can move to foundations." };
  }

  if (source.role === "tableau" && cardIndex !== source.cards.length - 1) {
    return { stacks, message: "Only a top tableau card can move to a foundation." };
  }

  const movingCard = source.cards[cardIndex];

  if (!movingCard?.faceUp) {
    return { stacks, message: "Only face-up cards can move to foundations." };
  }

  const foundationIndex = findFoundationIndexForCard(movingCard, stacks);
  const foundation = stacks[foundationIndex];

  if (!foundation || !canMoveToFoundation(movingCard, foundation)) {
    return { stacks, message: `${movingCard.code} cannot move to a foundation.` };
  }

  const nextStacks = [...stacks];
  const sourceCards = removeMovingCards(source, cardIndex, rules);

  nextStacks[sourceIndex] = source.role === "tableau" ? revealTopTableauCard({ ...source, cards: sourceCards }) : { ...source, cards: sourceCards };
  nextStacks[foundationIndex] = { ...foundation, cards: [...foundation.cards, movingCard] };

  return {
    stacks: nextStacks,
    message: `Moved ${movingCard.code} to ${foundation.title}.`,
    didMove: true,
    moveCountDelta: 1,
  };
};

// A deliberate batch command uses the same legality rules as an individual
// foundation move. It is not a strategy recommendation or a solver.
const moveNextCardToFoundation = (stacks: CardStack[], rules: CardSelectionRules): SolitaireMoveResult | null => {
  for (const stack of stacks) {
    if ((stack.role !== "tableau" && stack.role !== "waste") || stack.cards.length === 0) continue;

    const firstIndex = stack.role === "waste" && rules.wasteMode === "relaxed"
      ? getVisibleWasteStartIndex(stack, rules)
      : stack.cards.length - 1;
    for (let index = stack.cards.length - 1; index >= firstIndex; index -= 1) {
      const result = moveSingleCardToFoundationInStacks(stacks, stack, index, rules);
      if (result.didMove) return result;
    }
  }
  return null;
};

export const autoMoveToFoundationsInStacks = (
  stacks: CardStack[],
  rules: CardSelectionRules = {},
): SolitaireMoveResult => {
  let nextStacks = stacks;
  let movedCardCount = 0;
  let lastMessage = "";

  while (true) {
    const result = moveNextCardToFoundation(nextStacks, rules);
    if (!result) break;
    nextStacks = result.stacks;
    movedCardCount += 1;
    lastMessage = result.message;
  }

  if (movedCardCount === 0) {
    return { stacks, message: "No legal foundation moves available." };
  }

  return {
    stacks: nextStacks,
    message: movedCardCount === 1 ? lastMessage : `Auto-moved ${movedCardCount} cards to foundations.`,
    didMove: true,
    moveCountDelta: movedCardCount,
    autoMoveCountDelta: movedCardCount,
  };
};
