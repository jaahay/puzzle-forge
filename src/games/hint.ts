export type Hint = {
  prompt: string;
  explanation?: string;
  targets?: number[];
  moreTargets?: number[];
  steps?: string[];
  technique?: string;
  conclusion?: { index: number; values: string[] };
};

export type Deduction = Hint & {
  technique: string;
  targets: number[];
  moreTargets: number[];
  explanation: string;
  difficulty: number;
  impact: number;
};

// Stable ties follow board order. A conclusion at the selection outranks a
// nearby premise. More involved proofs cost more than a direct observation.
export function chooseStep(steps: Deduction[], selected?: number, recent?: number) {
  const relevance = (step: Deduction, cell?: number) => cell === undefined ? 0 :
    step.moreTargets.includes(cell) ? 2 : step.targets.includes(cell) ? 1 : 0;
  return steps.sort((a, b) =>
    relevance(b, selected) - relevance(a, selected) ||
    relevance(b, recent) - relevance(a, recent) ||
    a.difficulty - b.difficulty || b.impact - a.impact)[0];
}
