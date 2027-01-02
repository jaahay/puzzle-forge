import { chooseStep, type Deduction, type Hint } from "../hint";
import type { Topology } from "./rules";

export function loopHint(board: Topology, width: number, clues: readonly (number | null)[], marks: string[],
  selected?: number, recent?: number): Hint {
  const { faces, vertices, edges } = board;
  const at = (i: number, stride: number) => "row " + (1 + Math.floor(i / stride)) + ", column " + (1 + i % stride);
  const edgeName = (i: number) => (edges[i].row % 2 ? "vertical" : "horizontal") + " edge at " + at(edges[i].a, width + 1);
  const groups = [
    ...faces.flatMap((ids, i) => clues[i] == null ? [] : [{
      ids, counts: [clues[i]!], name: "clue " + clues[i] + " at " + at(i, width),
    }]),
    ...vertices.map((ids, i) => ({ ids, counts: [0, 2], name: "dot at " + at(i, width + 1) })),
  ];
  const touching = edges.map(() => [] as number[]);
  groups.forEach((g, i) => g.ids.forEach(e => touching[e].push(i)));
  const steps: Deduction[] = [];
  const offer = (i: number, line: boolean, targets: number[], technique: string, prompt: string,
    reason: string, difficulty: number, trace: string[] = []) => {
    steps.push({ technique, prompt, targets, moreTargets: [i], difficulty, impact: touching[i].length,
      steps: trace, explanation: reason + (line ? " Draw the " : " Exclude the ") + edgeName(i) + ".",
      conclusion: { index: i, values: [line ? "line" : "cross"] } });
  };
  const conflict = (targets: number[], where: string) => ({ targets, prompt: "The marks conflict around " + where + ". Check your work." });

  // A dot permits zero or two lines. A clue has just one allowed total.
  function count(ids: number[], counts: number[], state: string[]) {
    const free = ids.filter(i => !state[i]);
    const drawn = ids.filter(i => state[i] === "line").length;
    const valid = counts.filter(n => drawn <= n && n <= drawn + free.length);
    return { free, drawn, impossible: !valid.length, force: valid.length === 1 &&
      (valid[0] === drawn || valid[0] === drawn + free.length) ? valid[0] > drawn : undefined };
  }
  for (const { ids, counts, name } of groups) {
    const { free, drawn, impossible, force } = count(ids, counts, marks);
    if (impossible) return conflict(ids, name);
    if (force === undefined) continue;
    const rule = counts.length === 2 ? "A dot touches zero or two lines." : "This clue needs " + counts[0] + " lines.";
    for (const i of free) offer(i, force, ids, "count", "Count the edges around the " + name + ".",
      rule + " There are " + drawn + " drawn and " + free.length + " undecided.", 1);
  }

  // A corner's two edges stand or fall together.
  for (const [f, ids] of faces.entries()) {
    const clue = clues[f];
    if (clue !== 1 && clue !== 3) continue;
    for (const i of ids) {
      if (marks[i]) continue;
      const corner = [edges[i].a, edges[i].b].find(v => vertices[v].length === 2);
      if (corner === undefined) continue;
      offer(i, clue === 3, ids, "corner", "Look at the corner " + clue + " at " + at(f, width) + ".",
        clue === 3 ? "Without both corner edges only two sides remain for a 3." : "Both corner edges would already exceed 1.",
        2, ["Both edges at the corner dot must be drawn together or excluded together."]);
    }
  }

  // Between diagonal 3s each end needs at least one edge at the
  // meeting dot. Across a 2, at most one entering forces at least one
  // leaving. Propagation from both ends makes those counts exact.
  for (const [start, first] of faces.entries()) {
    if (clues[start] !== 3) continue;
    for (const dx of [-1, 1]) {
      let end = start;
      const targets = [...first];
      do {
        if (end % width + dx < 0 || end % width + dx >= width) break;
        end += width + dx;
        if (!faces[end]) break;
        targets.push(...faces[end]);
        if (clues[end] !== 3) continue;
        const far = [first[0], first[dx === 1 ? 3 : 1], faces[end][2], faces[end][dx === 1 ? 1 : 3]];
        if (far.some(i => marks[i] === "cross")) return conflict(targets, "the diagonal 3s");
        for (const i of far) if (!marks[i]) offer(i, true, targets, "diagonal", "Compare the 3s at " +
          at(start, width) + " and " + at(end, width) + ".",
          "Each 3 contributes exactly one edge towards the other. Both outer sides must be drawn.", 3,
          ["Each 3 needs at least one edge at its inward corner. Only two lines can meet at a dot.",
            ...(targets.length > 8 ? ["Each intervening 2 gets at most one edge on the near corner, so it needs at least one on the far corner. Follow this from both ends."] : [])]);
      } while (clues[end] === 2);
    }
    for (const [other, side] of [[start + 1, 1], [start + width, 2]]) {
      if (clues[other] !== 3 || (side === 1 && start % width === width - 1)) continue;
      const targets = [...first, ...faces[other]];
      for (const i of [first[(side + 2) % 4], faces[other][side]]) {
        if (marks[i] === "cross") return conflict(targets, "the adjacent 3s");
        if (!marks[i]) offer(i, true, targets, "adjacent", "Compare the neighbouring 3s at " + at(start, width) + " and " + at(other, width) + ".",
          "That would block two sides of the other 3, leaving too few.", 2,
          ["Leaving out the far side forces the other three sides, filling both dots on the shared edge."]);
      }
    }
  }

  // Connectivity on dots detects small closed paths. On the dual graph
  // a line flips inside/outside, an exclusion preserves it.
  const outside = faces.length;
  const sides = edges.map(() => [] as number[]);
  faces.forEach((ids, f) => ids.forEach(i => sides[i].push(f)));
  const dual = Array.from({ length: outside + 1 }, () => [] as number[]);
  sides.forEach((pair, i) => {
    if (pair.length === 1) pair.push(outside);
    if (marks[i]) pair.forEach(f => dual[f].push(i));
  });
  const region = dual.map(() => -1), color = dual.map(() => 0);
  const paths = dual.map(() => [] as number[]);
  for (const root of dual.keys()) {
    if (region[root] !== -1) continue;
    region[root] = root;
    const stack = [root];
    while (stack.length) {
      const f = stack.pop()!;
      for (const i of dual[f]) {
        const [a, b] = sides[i], next = a === f ? b : a;
        const value = color[f] ^ Number(marks[i] === "line");
        if (region[next] !== -1) {
          if (color[next] !== value) return conflict([...paths[f], ...paths[next], i], edgeName(i));
          continue;
        }
        region[next] = root;
        color[next] = value;
        paths[next] = [...paths[f], i];
        stack.push(next);
      }
    }
  }
  const lines = edges.filter((_, i) => marks[i] === "line").length;
  const component = vertices.map(() => -1);
  const chains = vertices.map(() => [] as number[]);
  for (const root of vertices.keys()) {
    if (component[root] !== -1) continue;
    const stack = [root], chain = new Set<number>();
    component[root] = root;
    while (stack.length) {
      const v = stack.pop()!;
      for (const i of vertices[v]) if (marks[i] === "line") {
        chain.add(i);
        const next = edges[i].a === v ? edges[i].b : edges[i].a;
        if (component[next] < 0) { component[next] = root; stack.push(next); }
      }
    }
    chains[root] = [...chain];
    if (chain.size && [...chain].every(i => [edges[i].a, edges[i].b].every(v =>
      vertices[v].filter(e => marks[e] === "line").length === 2)) &&
      (chain.size < lines || faces.some((ids, f) => clues[f] != null && ids.filter(e => chain.has(e)).length !== clues[f])))
      return conflict([...chain], "a loop that closes too early");
  }
  for (const [i, { a, b }] of edges.entries()) {
    if (marks[i]) continue;
    const chain = chains[component[a]];
    if (component[a] === component[b] && (chain.length < lines || faces.some((ids, f) =>
      clues[f] != null && ids.filter(e => marks[e] === "line" || e === i).length !== clues[f])))
      offer(i, false, [...chain, i], "single loop", "Follow the path beside the " + edgeName(i) + ".",
        "Closing this path would leave a line outside it or a clue unsatisfied.", 2);
    const [x, y] = sides[i];
    if (region[x] !== region[y]) continue;
    const path = [...paths[x].filter(e => !paths[y].includes(e)), ...paths[y].filter(e => !paths[x].includes(e))];
    const crossings = path.filter(e => marks[e] === "line").length;
    offer(i, color[x] !== color[y], [...path, i], "parity", "Compare the two sides of the " + edgeName(i) + ".",
      "The marked route crosses " + crossings + " lines. The two sides are " + (crossings % 2 ? "opposite." : "alike."),
      3, ["Each line switches between inside and outside. Excluded edges keep you on the same side."]);
  }

  // Individually feasible groups can force opposite marks on the same
  // edge. Report their conflict before ranking either suggestion.
  const forced = new Map<number, Deduction>();
  for (const step of steps) {
    const i = step.moreTargets[0];
    const other = forced.get(i);
    if (other && other.conclusion?.values[0] !== step.conclusion?.values[0])
      return conflict([...new Set([...other.targets, ...step.targets])], "the " + edgeName(i));
    forced.set(i, step);
  }

  // Follow one hypothetical edge through neighbouring constraints. Revisit
  // a group only after a newly forced edge. This includes diagonal chains.
  function trial(index: number, line: boolean) {
    const state = marks.slice();
    state[index] = line ? "line" : "cross";
    const queue = [...touching[index]];
    const trace: string[] = [];
    const targets = new Set([index]);
    for (let k = 0; k < queue.length; k++) {
      const { ids, counts, name } = groups[queue[k]];
      const { impossible, free, force } = count(ids, counts, state);
      if (impossible) return { trace, targets: [...new Set([...targets, ...ids])], name };
      if (force === undefined || !free.length) continue;
      ids.forEach(e => targets.add(e));
      trace.push("The " + name + " requires " + (force ? "drawing" : "excluding") + " every remaining edge there.");
      for (const e of free) {
        state[e] = force ? "line" : "cross";
        queue.push(...touching[e]);
      }
    }
  }
  if (!steps.length) for (const i of edges.keys()) {
    if (marks[i]) continue;
    const yes = trial(i, true), no = trial(i, false);
    if (yes && no) return conflict([i], edgeName(i));
    const failed = yes ?? no;
    if (!failed) continue;
    offer(i, !!no, failed.targets, "contradiction", "Trace the consequences at the " + edgeName(i) + ".",
      "That makes the " + failed.name + " impossible.", 4 + failed.trace.length,
      [(yes ? "Try drawing the " : "Try excluding the ") + edgeName(i) + ".", ...failed.trace]);
  }
  return chooseStep(steps, selected, recent) ?? { prompt: "No forced edge found with these techniques." };
}
