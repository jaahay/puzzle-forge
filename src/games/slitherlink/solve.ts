import { isSingleLoop, type Topology } from "./rules";

type Constraint = { indices: number[]; totals: number[] };

// Exhaustive search with propagation; a cutoff is never a uniqueness proof.
export const countLoopSolutions = (topology: Topology, clues: (number | null)[], nodeLimit = 2500) => {
  const constraints: Constraint[] = [
    ...topology.faces.flatMap((indices, i) => clues[i] === null ? [] : [{ indices, totals: [clues[i]!] }]),
    ...topology.vertices.map(indices => ({ indices, totals: [0, 2] })),
  ];
  let nodes = 0, count = 0, exhausted = false;
  const visit = (state: Int8Array) => {
    if (count >= 2 || exhausted) return;
    if (++nodes > nodeLimit) { exhausted = true; return; }
    let changed = true;
    while (changed) {
      changed = false;
      for (const { indices, totals } of constraints) {
        let on = 0, unknown = 0;
        for (const i of indices) {
          if (state[i] === 1) on++;
          else if (state[i] === -1) unknown++;
        }
        const allowed = totals.filter(n => n >= on && n <= on + unknown);
        if (!allowed.length) return;
        if (unknown && (allowed.every(n => n === on) || allowed.every(n => n === on + unknown))) {
          const mark = Number(allowed[0] !== on);
          for (const i of indices) if (state[i] === -1) state[i] = mark;
          changed = true;
        }
      }
    }
    // If a closed component already exists, no other edge can belong to the loop.
    // This also rejects a premature loop with a disconnected open component.
    const seen = new Set<number>();
    for (let e = 0; e < state.length; e++) {
      if (state[e] !== 1 || seen.has(e)) continue;
      const queue = [e]; seen.add(e);
      let closed = true;
      for (let j = 0; j < queue.length; j++) {
        const { a, b } = topology.edges[queue[j]];
        for (const v of [a, b]) {
          const incident = topology.vertices[v].filter(i => state[i] === 1);
          if (incident.length !== 2) closed = false;
          for (const i of incident) if (!seen.has(i)) { seen.add(i); queue.push(i); }
        }
      }
      if (closed) {
        if (state.some((mark, i) => mark === 1 && !queue.includes(i))) return;
        if (topology.faces.every((face, i) => clues[i] === null || face.filter(x => state[x] === 1).length === clues[i])) count++;
        return;
      }
    }
    // Branch on a constrained edge first (clue constraints precede vertices).
    let choice = -1, best = Infinity;
    for (const { indices } of constraints) {
      const unknown = indices.filter(i => state[i] === -1);
      if (unknown.length && unknown.length < best) { best = unknown.length; choice = unknown[0]; }
    }
    if (choice < 0) {
      if (isSingleLoop(topology, state)) count++;
      return;
    }
    for (const mark of [1, 0]) {
      const next = state.slice(); next[choice] = mark; visit(next);
      if (count >= 2 || exhausted) break;
    }
  };
  visit(new Int8Array(topology.edges.length).fill(-1));
  return { count, exhausted, nodes };
};
