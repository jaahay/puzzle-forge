import type { GridGeneratedPuzzle, PuzzleCell } from "../../catalog/types";

export type EdgeMark = "" | "line" | "cross";
export const isEdgeMark = (value: string): value is EdgeMark => value === "" || value === "line" || value === "cross";

// Doubled lattice coordinates distinguish horizontal and vertical edges, with
// one stable entry per edge, not one entry per adjacent clue.
export const makeTopology = (width: number, height: number) => {
  const edges: { row: number; column: number; a: number; b: number }[] = [];
  const vertices: number[][] = Array.from({ length: (width + 1) * (height + 1) }, () => []);
  const vertex = (r: number, c: number) => r * (width + 1) + c;
  const add = (row: number, column: number, a: number, b: number) => {
    const i = edges.length;
    edges.push({ row, column, a, b });
    vertices[a].push(i); vertices[b].push(i);
    return i;
  };
  const horizontal = Array.from({ length: height + 1 }, (_, r) =>
    Array.from({ length: width }, (_, c) => add(2*r, 2*c+1, vertex(r,c), vertex(r,c+1))));
  const vertical = Array.from({ length: height }, (_, r) =>
    Array.from({ length: width + 1 }, (_, c) => add(2*r+1, 2*c, vertex(r,c), vertex(r+1,c))));
  const faces = Array.from({ length: width * height }, (_, i) => {
    const r = Math.floor(i / width), c = i % width;
    return [horizontal[r][c], vertical[r][c+1], horizontal[r+1][c], vertical[r][c]];
  });
  return { edges, vertices, faces };
};
export type Topology = ReturnType<typeof makeTopology>;

// A nonempty connected 2-regular subgraph is exactly one simple cycle.
export const isSingleLoop = (topology: Topology, values: ArrayLike<number>) => {
  const { edges, vertices } = topology;
  const first = edges.findIndex((_, i) => values[i] === 1);
  if (first < 0 || vertices.some(v => { const n = v.filter(i => values[i] === 1).length; return n !== 0 && n !== 2; })) return false;
  const seen = new Set<number>([first]), queue = [first];
  for (let i = 0; i < queue.length; i++) {
    const { a, b } = edges[queue[i]];
    for (const e of [...vertices[a], ...vertices[b]]) if (values[e] === 1 && !seen.has(e)) {
      seen.add(e); queue.push(e);
    }
  }
  return edges.every((_, i) => values[i] !== 1 || seen.has(i));
};

export const isSlitherlinkSolved = (puzzle: GridGeneratedPuzzle, cells: PuzzleCell[]) => {
  const topology = makeTopology(puzzle.width, puzzle.height);
  const clues = puzzle.slitherlinkClues;
  if (!clues || cells.length !== topology.edges.length) return false;
  const values = cells.map(c => Number(c.value === "line"));
  return isSingleLoop(topology, values) &&
    topology.faces.every((face, i) => clues[i] === null || face.reduce((n, e) => n + values[e], 0) === clues[i]);
};

export const incorrectEdges = (puzzle: GridGeneratedPuzzle, cells: PuzzleCell[]) =>
  cells.flatMap((cell, i) => cell.value && (cell.value === "line") !== (puzzle.answerKey?.[i] === "line") ? [i] : []);

export const nextEdgeMark = (current: string, mode: "line" | "cross"): EdgeMark =>
  current === mode ? "" : mode;
