// Construction domain; the catalog may expose a smaller preview range.
export const minCrosswordDimension = 5;
export const maxCrosswordDimension = 15;
export const isCrosswordDimension = (value: number) =>
  Number.isInteger(value) && value >= minCrosswordDimension && value <= maxCrosswordDimension;

export type CrosswordDirection = "across" | "down";

export type CrosswordEntry = {
  number: number;
  direction: CrosswordDirection;
  cells: readonly number[];
};

export type CrosswordTopology = {
  width: number;
  height: number;
  blocks: readonly boolean[];
  numbers: readonly (number | null)[];
  entries: readonly CrosswordEntry[];
};

// A spelling participates in fill once, independently of how many senses
// or alternative formulations it has. The runtime needs only the clue
// group for each sense, not the offline editorial meaning or topic labels.
export type CrosswordSense = {
  clues: readonly string[];
};

export type CrosswordAnswer = {
  answer: string;
  senses: readonly CrosswordSense[];
};

export type CrosswordBoard = Omit<CrosswordTopology, "entries"> & {
  seed: string;
  solution: string; // Row-major ASCII letters and # for blocks.
  entries: readonly (CrosswordEntry & { clue: string })[];
  checksum: string;
};

// The same run predicate is used for full validation and local block cuts.
const hasValidRuns = (blocks: readonly boolean[], start: number, step: number, length: number): boolean => {
  let run = 0;
  for (let position = 0; position < length; position++) {
    if (!blocks[start + position * step]) run++;
    else {
      if (run > 0 && run < 3) return false;
      run = 0;
    }
  }
  return run === 0 || run >= 3;
};

const hasConnectedOpenCells = (blocks: readonly boolean[], width: number): boolean => {
  const first = blocks.indexOf(false);
  if (first < 0) return false;
  const seen = new Uint8Array(blocks.length);
  const queue = [first];
  seen[first] = 1;
  const visit = (cell: number) => {
    if (cell < 0 || cell >= blocks.length || blocks[cell] || seen[cell]) return;
    seen[cell] = 1;
    queue.push(cell);
  };
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const cell = queue[cursor];
    visit(cell - width);
    visit(cell + width);
    if (cell % width > 0) visit(cell - 1);
    if (cell % width < width - 1) visit(cell + 1);
  }
  return blocks.every((blocked, cell) => blocked || seen[cell] === 1);
};

// A valid mask has one nonempty connected playable region and no maximal
// Across or Down run shorter than three. Both directions are fully checked.
export const isCrosswordMaskValid = (blocks: readonly boolean[], width: number, height: number): boolean => {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 3 || height < 3 ||
      blocks.length !== width * height) return false;
  for (let row = 0; row < height; row++) {
    if (!hasValidRuns(blocks, row * width, 1, width)) return false;
  }
  for (let col = 0; col < width; col++) {
    if (!hasValidRuns(blocks, col, width, height)) return false;
  }
  return hasConnectedOpenCells(blocks, width);
};

// Precondition: the previous mask was valid at these dimensions and
// changedCells contains every newly blocked cell. Unchanged rows and columns
// retain their valid runs; connectivity is global and still needs checking.
export const isCrosswordMaskValidAfterBlocking = (
  blocks: readonly boolean[], width: number, height: number, changedCells: Iterable<number>,
): boolean => {
  const rows = new Set<number>();
  const cols = new Set<number>();
  for (const cell of changedCells) {
    rows.add(Math.floor(cell / width));
    cols.add(cell % width);
  }
  for (const row of rows) {
    if (!hasValidRuns(blocks, row * width, 1, width)) return false;
  }
  for (const col of cols) {
    if (!hasValidRuns(blocks, col, width, height)) return false;
  }
  return hasConnectedOpenCells(blocks, width);
};

// Read maximal runs; number shared Across/Down starts only once.
export const buildCrosswordTopology = (rows: readonly string[]): CrosswordTopology => {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  if (!width || !height || rows.some(row => row.length !== width || !/^[.#]+$/.test(row))) {
    throw new Error("Malformed crossword layout.");
  }
  return buildCrosswordTopologyFromMask([...rows.join("")].map(cell => cell === "#"), width, height);
};

export const buildCrosswordTopologyFromMask = (
  mask: readonly boolean[], width: number, height: number,
): CrosswordTopology => {
  if (!isCrosswordMaskValid(mask, width, height)) {
    throw new Error("Crossword layout must be connected, fully checked and have entries of at least three letters.");
  }
  const blocks = [...mask];
  const numbers: (number | null)[] = blocks.map(() => null);
  const entries: CrosswordEntry[] = [];
  let number = 0;
  for (let cell = 0; cell < blocks.length; cell++) {
    if (blocks[cell]) continue;
    const across = cell % width === 0 || blocks[cell - 1];
    const down = cell < width || blocks[cell - width];
    if (!across && !down) continue;
    numbers[cell] = ++number;
    for (const direction of ["across", "down"] as const) {
      if (direction === "across" ? !across : !down) continue;
      const step = direction === "across" ? 1 : width;
      const cells: number[] = [];
      for (let i = cell; i < blocks.length && !blocks[i]
          && (direction === "down" || Math.floor(i / width) === Math.floor(cell / width)); i += step) {
        cells.push(i);
      }
      entries.push({ number, direction, cells });
    }
  }
  return { width, height, blocks, numbers, entries };
};
