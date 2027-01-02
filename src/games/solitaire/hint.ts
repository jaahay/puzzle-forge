import type { CardStack } from "../../catalog/types";
import { canMoveToFoundation, canMoveToTableau, canSelectFromStack, type CardSelectionRules } from "../../interactions/cardRules";
import type { SolitaireStockAction } from "../../app/solitaireStock";
import type { Hint } from "../hint";

export function cardHint(stacks: CardStack[], variation: CardSelectionRules | undefined, stock: SolitaireStockAction, selected?: string): Hint {
  const moves: { score: number; hint: Hint }[] = [];
  stacks.forEach((from, source) => {
    if (from.role !== "waste" && from.role !== "tableau") return;
    from.cards.forEach((card, i) => {
      if (!canSelectFromStack(from, i, variation)) return;
      const single = from.role === "waste" || i === from.cards.length - 1;
      const turns = from.role === "tableau" && i > 0 && !from.cards[i-1].faceUp;
      const frees = from.role === "tableau" && i === 0;
      stacks.forEach((to, destination) => {
        if (from === to || (frees && !to.cards.length && to.role === "tableau")) return;
        const foundation = to.role === "foundation" && single && canMoveToFoundation(card, to);
        if (!foundation && !(to.role === "tableau" && canMoveToTableau(card, to))) return;
        const reason = turns ? "This uncovers a face-down card." : frees ? "This opens a column for a king." :
          foundation ? "This builds the suit in order." : from.role === "waste" ? "This brings a waste card into play." :
          "This rearranges the tableau. Check what becomes accessible before committing.";
        moves.push({
          score: (turns ? 10 : frees ? 7 : foundation ? 5 : from.role === "waste" ? 4 : 0) + Number(from.id === selected),
          hint: { prompt: "Look at " + from.title + ".", targets: [source], moreTargets: [source, destination],
            explanation: "Move " + card.label + (single ? "" : " and its run") + " to " + to.title + ". " + reason },
        });
      });
    });
  });
  const best = moves.sort((a, b) => b.score - a.score)[0];
  if ((!best || best.score < 2) && (stock === "draw" || stock === "redeal"))
    return { prompt: "Consider the stock.", explanation: stock === "draw" ? "Draw to see another option." : "Redeal to revisit the waste." };
  return best?.hint ?? { prompt: "No productive move found. Consider undoing a move." };
}
