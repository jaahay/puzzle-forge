export type CageOperator = "=" | "+" | "−" | "×" | "÷";

export type ArithmeticCage = {
  cells: number[];
  operator: CageOperator;
  target: number;
};

export const cageResult = (operator: CageOperator, values: number[]): number => {
  switch (operator) {
    case "=": return values[0];
    case "+": return values.reduce((sum, value) => sum + value, 0);
    case "×": return values.reduce((product, value) => product * value, 1);
    case "−": return Math.abs(values[0] - values[1]);
    case "÷": return Math.max(...values) / Math.min(...values);
  }
};

// Each tuple respects both arithmetic and the Latin constraints within its cage.
export const cageTuples = (size: number, cage: ArithmeticCage): number[][] => {
  const tuples: number[][] = [];
  const values: number[] = [];
  const visit = () => {
    const position = values.length;
    if (position === cage.cells.length) {
      if (cageResult(cage.operator, values) === cage.target) tuples.push([...values]);
      return;
    }
    const cell = cage.cells[position];
    for (let value = 1; value <= size; value++) {
      if (values.some((previous, i) => previous === value &&
        (Math.floor(cage.cells[i] / size) === Math.floor(cell / size) || cage.cells[i] % size === cell % size))) continue;
      values.push(value);
      visit();
      values.pop();
    }
  };
  visit();
  return tuples;
};

// Exact bounded-count solver: choose the cage with fewest currently legal tuples.
export const countCalcudokuSolutions = (size: number, cages: ArithmeticCage[], limit = 2): number => {
  const options = cages.map(cage => cageTuples(size, cage));
  const rows = Array<number>(size).fill(0);
  const columns = Array<number>(size).fill(0);
  const assigned = cages.map(() => false);
  let count = 0;
  const search = (remaining: number) => {
    if (count >= limit) return;
    if (!remaining) { count++; return; }
    let best = -1;
    let choices: number[][] = [];
    for (let i = 0; i < cages.length; i++) {
      if (assigned[i]) continue;
      const viable = options[i].filter(tuple => cages[i].cells.every((cell, j) =>
        !((rows[Math.floor(cell / size)] | columns[cell % size]) & (1 << tuple[j]))));
      if (!viable.length) return;
      if (best < 0 || viable.length < choices.length) { best = i; choices = viable; }
      if (choices.length === 1) break;
    }
    assigned[best] = true;
    const toggle = (tuple: number[]) => cages[best].cells.forEach((cell, j) => {
      rows[Math.floor(cell / size)] ^= 1 << tuple[j];
      columns[cell % size] ^= 1 << tuple[j];
    });
    for (const tuple of choices) {
      toggle(tuple);
      search(remaining - 1);
      toggle(tuple);
      if (count >= limit) break;
    }
    assigned[best] = false;
  };
  search(cages.length);
  return count;
};

export const validCalcudokuEntry = (size: number, value: string, candidates = "") =>
  (value === "" || (value.length === 1 && Number(value) >= 1 && Number(value) <= size)) &&
  (!candidates || (!value && [...candidates].every((digit, i) =>
    Number(digit) >= 1 && Number(digit) <= size && (i === 0 || digit > candidates[i - 1]))));

export const toggleCandidate = (candidates: string, digit: string) =>
  candidates.includes(digit) ? candidates.replace(digit, "") : [...candidates, digit].sort().join("");
