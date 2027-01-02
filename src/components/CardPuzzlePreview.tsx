import { useRef, type MutableRef } from "preact/hooks";
import type { CardStack, PlayingCard, SolitaireVariation } from "../catalog/types";
import type { SolitaireStockAction } from "../app/solitaireStock";
import { defaultSolitaireVariation } from "../games/solitaire/variation";
import {
  canMoveToFoundation,
  canMoveToTableau,
  canSelectFromStack,
  getVisibleWasteStartIndex,
  isSelectedCard,
  type CardSelection,
} from "../interactions/cardRules";

type LastCardClick = {
  board: readonly CardStack[];
  stackId: string;
  cardIndex: number;
  code: string;
  clickedAt: number;
};

type TargetState = "valid" | "invalid" | null;

type CardStackProps = {
  hinted?: boolean;
  stack: CardStack;
  stacks: CardStack[];
  selectedCard: CardSelection | null;
  variation: SolitaireVariation;
  disabled: boolean;
  lastCardClick: MutableRef<LastCardClick | null>;
  stockAction: SolitaireStockAction;
  onCardClick: (stack: CardStack, cardIndex: number) => void;
  onCardDoubleClick: (stack: CardStack, cardIndex: number) => void;
  onStackClick: (stack: CardStack) => void;
};

// Keep the first tap immediate, while allowing an unhurried second tap.
const repeatedCardClickThresholdMs = 600;

export const isRepeatedCardClick = (
  previous: LastCardClick | null,
  current: LastCardClick | null,
  selectedCard: CardSelection | null,
): boolean => Boolean(
  previous && current &&
  previous.board === current.board &&
  selectedCard?.stackId === current.stackId &&
  selectedCard.cardIndex === current.cardIndex &&
  previous.stackId === current.stackId &&
  previous.cardIndex === current.cardIndex &&
  previous.code === current.code &&
  current.clickedAt >= previous.clickedAt &&
  current.clickedAt - previous.clickedAt <= repeatedCardClickThresholdMs
);

const getNow = () => (typeof performance === "undefined" ? Date.now() : performance.now());
const suitFromCode = (card: PlayingCard) => card.code.slice(-1);
const rankFromCode = (card: PlayingCard) => card.code.slice(0, -1);

const getFoundationPlaceholder = (stack: CardStack) => stack.title.match(/[♣♦♥♠]/u)?.[0] ?? "A";

const getStackCountLabel = (stack: CardStack) => {
  if (stack.role === "stock" || stack.role === "waste") {
    return `${stack.cards.length}`;
  }

  if (stack.role === "foundation") {
    return `${stack.cards.length}/13`;
  }

  const faceDownCount = stack.cards.filter((card) => !card.faceUp).length;
  return faceDownCount > 0 ? `${stack.cards.length}, ${faceDownCount} hidden` : `${stack.cards.length}`;
};

const getRenderedCards = (stack: CardStack, variation: SolitaireVariation) => {
  if (stack.role === "waste") {
    const firstRenderedIndex = getVisibleWasteStartIndex(stack, variation);
    return {
      cards: stack.cards.slice(firstRenderedIndex),
      firstRenderedIndex,
    };
  }

  if (stack.role === "stock" || stack.role === "foundation") {
    return {
      cards: stack.cards.slice(-1),
      firstRenderedIndex: Math.max(stack.cards.length - 1, 0),
    };
  }

  return {
    cards: stack.cards,
    firstRenderedIndex: 0,
  };
};

const getSelectedMove = (stacks: CardStack[], selectedCard: CardSelection | null) => {
  if (!selectedCard) {
    return null;
  }

  const sourceStack = stacks.find((stack) => stack.id === selectedCard.stackId);
  const card = sourceStack?.cards[selectedCard.cardIndex];

  if (!sourceStack || !card) {
    return null;
  }

  return {
    card,
    sourceStack,
    cardCount: sourceStack.role === "tableau" ? sourceStack.cards.length - selectedCard.cardIndex : 1,
  };
};

const getTargetState = (stack: CardStack, stacks: CardStack[], selectedCard: CardSelection | null): TargetState => {
  const selectedMove = getSelectedMove(stacks, selectedCard);

  if (!selectedMove || stack.id === selectedMove.sourceStack.id || stack.role === "stock" || stack.role === "waste") {
    return null;
  }

  if (stack.role === "foundation") {
    return selectedMove.cardCount === 1 && canMoveToFoundation(selectedMove.card, stack) ? "valid" : "invalid";
  }

  if (stack.role === "tableau") {
    return canMoveToTableau(selectedMove.card, stack) ? "valid" : "invalid";
  }

  return null;
};

const renderPlayingCard = (
  card: PlayingCard,
  stack: CardStack,
  stacks: CardStack[],
  index: number,
  selectedCard: CardSelection | null,
  variation: SolitaireVariation,
  targetState: TargetState,
  disabled: boolean,
  lastCardClick: MutableRef<LastCardClick | null>,
  onCardClick: (stack: CardStack, cardIndex: number) => void,
  onCardDoubleClick: (stack: CardStack, cardIndex: number) => void,
) => {
  const selected = isSelectedCard(selectedCard, stack, index);
  const rank = rankFromCode(card);
  const suit = suitFromCode(card);
  const canInteract = !disabled && card.faceUp && canSelectFromStack(stack, index, variation);

  return (
    <button
      aria-label={stack.role === "stock" ? `Draw from stock (${stack.cards.length} remaining)` : card.faceUp ? `${card.label}${targetState === "valid" ? "; valid target" : targetState === "invalid" ? "; invalid target" : ""}` : "Face-down card"}
      aria-pressed={canInteract ? selected : undefined}
      class={`playing-card ${card.faceUp ? card.color : "back"} ${card.faceUp ? "face-up" : "face-down"} ${selected ? "selected-card" : ""} ${canInteract ? "playable-card" : "locked-card"} ${targetState === "valid" ? "valid-target-card" : ""} ${targetState === "invalid" ? "invalid-target-card" : ""}`}
      disabled={disabled || (stack.role !== "stock" && !canInteract)}
      key={`${stack.id}-${index}-${card.code}`}
      onClick={(event) => {
        if (stack.role === "stock") {
          lastCardClick.current = null;
          onCardClick(stack, index);
          return;
        }

        const currentClick = event.detail > 0 ? { board: stacks, stackId: stack.id, cardIndex: index, code: card.code, clickedAt: getNow() } : null;

        if (isRepeatedCardClick(lastCardClick.current, currentClick, selectedCard)) {
          lastCardClick.current = null;
          onCardDoubleClick(stack, index);
          return;
        }

        lastCardClick.current = currentClick;
        onCardClick(stack, index);
      }}
      type="button"
    >
      {card.faceUp ? (
        <>
          <span class="card-corner card-corner-top">
            <span>{rank}</span>
            <span>{suit}</span>
          </span>
          <span class="card-center-suit" aria-hidden="true">
            {suit}
          </span>
          <span class="card-corner card-corner-bottom" aria-hidden="true">
            <span>{rank}</span>
            <span>{suit}</span>
          </span>
        </>
      ) : (
        <span class="card-back-mark">{stack.role === "stock" ? stack.cards.length : "PF"}</span>
      )}
    </button>
  );
};

const renderCardStack = ({ hinted, stack, stacks, selectedCard, variation, disabled, lastCardClick, stockAction, onCardClick, onCardDoubleClick, onStackClick }: CardStackProps) => {
  const { cards: cardsToRender, firstRenderedIndex } = getRenderedCards(stack, variation);
  const targetState = disabled ? null : getTargetState(stack, stacks, selectedCard);
  const stockCanRedeal = stockAction === "redeal";
  const placeholderLabel =
    stack.role === "foundation" ? getFoundationPlaceholder(stack) : stack.role === "stock" ? (stockCanRedeal ? "↻" : "—") : stack.role === "tableau" ? "K" : "";
  const placeholderDescription = stack.role === "stock"
    ? stockCanRedeal ? "Redeal waste into stock" : stockAction === "limit" ? "Redeal limit reached" : "Stock and waste are empty"
    : `${stack.title} is empty${targetState === "valid" ? "; valid target" : targetState === "invalid" ? "; invalid target" : ""}`;
  const topCardIndex = stack.cards.length - 1;

  return (
    <div
      aria-label={`${stack.title}: ${getStackCountLabel(stack)}`}
      data-hint-target={hinted} class={`card-stack ${stack.role} ${targetState === "valid" ? "valid-target" : ""} ${targetState === "invalid" ? "invalid-target" : ""}`}
      key={stack.id}
    >
      <div class="playing-card-list">
        {cardsToRender.length > 0 ? (
          cardsToRender.map((card, index) => {
            const renderedCardIndex = firstRenderedIndex + index;
            const renderedTargetState = renderedCardIndex === topCardIndex ? targetState : null;

            return renderPlayingCard(card, stack, stacks, renderedCardIndex, selectedCard, variation, renderedTargetState, disabled, lastCardClick, onCardClick, onCardDoubleClick);
          })
        ) : (
          <button
            class={`playing-card placeholder ${targetState === "valid" ? "drop-target valid-target-card" : ""} ${targetState === "invalid" ? "invalid-target-card" : ""}`}
            aria-label={placeholderDescription}
            title={placeholderDescription}
            disabled={disabled || stack.role === "waste" || (stack.role === "stock" && !stockCanRedeal)}
            onClick={() => { lastCardClick.current = null; onStackClick(stack); }}
            type="button"
          >
            <span>{placeholderLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
};

type CardPuzzlePreviewProps = {
  highlights?: (index: number) => boolean | undefined;
  stacks: CardStack[];
  selectedCard: CardSelection | null;
  stockAction: SolitaireStockAction;
  variation?: SolitaireVariation;
  disabled?: boolean;
  onCardClick: (stack: CardStack, cardIndex: number) => void;
  onCardDoubleClick: (stack: CardStack, cardIndex: number) => void;
  onStackClick: (stack: CardStack) => void;
};

export const CardPuzzlePreview = ({
  highlights,
  stacks,
  selectedCard,
  stockAction,
  variation = defaultSolitaireVariation,
  disabled = false,
  onCardClick,
  onCardDoubleClick,
  onStackClick,
}: CardPuzzlePreviewProps) => {
  const lastCardClick = useRef<LastCardClick | null>(null);
  if (disabled) lastCardClick.current = null;
  const stockAndWaste = stacks.filter((stack) => stack.role === "stock" || stack.role === "waste");
  const foundations = stacks.filter((stack) => stack.role === "foundation");
  const tableau = stacks.filter((stack) => stack.role === "tableau");
  const foundationCardCount = foundations.reduce((total, stack) => total + stack.cards.length, 0);
  const hiddenTableauCardCount = tableau.reduce(
    (total, stack) => total + stack.cards.filter((card) => !card.faceUp).length,
    0,
  );
  const renderStack = (stack: CardStack) => renderCardStack({
    hinted: highlights?.(stacks.indexOf(stack)),
    stack,
    stacks,
    selectedCard,
    variation,
    disabled,
    lastCardClick,
    stockAction,
    onCardClick,
    onCardDoubleClick,
    onStackClick,
  });

  return (
    <div class="cards-layout">
      <div class="solitaire-board-header">
        <div class="solitaire-summary-metrics" aria-label="Solitaire progress summary">
          <span aria-label={`${foundationCardCount} of 52 cards on foundations`}>♣ {foundationCardCount}/52</span>
          <span aria-label={`${hiddenTableauCardCount} hidden tableau cards`}>◐ {hiddenTableauCardCount}</span>
        </div>
        <div class="card-board-top-row">
          <div class="card-row stock-row">{stockAndWaste.map(renderStack)}</div>
          <div class="card-row foundation-row">{foundations.map(renderStack)}</div>
        </div>
      </div>
      <div class="solitaire-tableau-scroll">
        <div class="card-row tableau-row">{tableau.map(renderStack)}</div>
      </div>
    </div>
  );
};
