import type { JigsawPiece, TilePuzzlePiece } from "../catalog/types";
import type { Hint } from "./hint";

const place = (i: number, width: number) => "row " + (Math.floor(i / width) + 1) + ", column " + (i % width + 1);

export function swapHint(tiles: TilePuzzlePiece[], width: number, selected: string | null): Hint {
  const wrong = tiles.filter(t => t.currentIndex !== t.solvedIndex);
  const byPosition = new Map(tiles.map(t => [t.currentIndex, t]));
  const chosen = tiles.find(t => t.id === selected);
  if (chosen && chosen.currentIndex === chosen.solvedIndex)
    return { prompt: "That tile is in place. Deselect it before choosing another pair.", targets: [chosen.currentIndex] };
  const first = chosen ?? wrong.find(t => byPosition.get(t.solvedIndex)?.solvedIndex === t.currentIndex) ?? wrong[0];
  if (!first) return { prompt: "All tiles are in place." };
  const cycle = new Set<number>();
  let i = first.currentIndex;
  while (!cycle.has(i)) {
    cycle.add(i);
    i = byPosition.get(i)!.solvedIndex;
  }
  return { prompt: "Compare the tile at " + place(first.currentIndex, width) + " with the reference.",
    targets: [first.currentIndex], moreTargets: [first.currentIndex, first.solvedIndex],
    explanation: "Swap it with " + place(first.solvedIndex, width) + ". " +
      (cycle.size === 2 ? "Both tiles will be home." : "This puts one tile home and shortens a cycle of " + cycle.size + " tiles.") };
}

// Route the gap and only the target tiles. Other tiles are interchangeable
// until their turn. Finish rows in pairs, then work across the last two rows.
export function slideHint(tiles: TilePuzzlePiece[], width: number, height: number, gap: number): Hint {
  const positions = new Map(tiles.map(t => [t.solvedIndex, t.currentIndex]));
  const locked = new Set<number>();
  const groups: number[][] = [];
  for (let r = 0; r < height - 2; r++) {
    for (let c = 0; c < width - 2; c++) groups.push([r * width + c]);
    groups.push([(r+1)*width-2, (r+1)*width-1]);
  }
  for (let c = 0; c < width - 2; c++) groups.push([(height-2)*width+c, (height-1)*width+c]);
  const end = width * height - 1;
  groups.push([end-width-1, end-width, end-1]);
  const goal = groups.find(ids => {
    if (ids.some(i => positions.get(i) !== i)) return true;
    ids.forEach(i => locked.add(i));
    return false;
  });
  if (!goal) return { prompt: "The picture is complete." };
  const start = goal.map(i => positions.get(i)!);
  const queue = [{ hole: gap, tracked: start, first: -1, depth: 0 }];
  const seen = new Set([gap + ":" + start.join(",")]);
  for (let k = 0; k < queue.length && k < 24000; k++) {
    const { hole, tracked, first, depth } = queue[k];
    for (const next of [hole-width, hole+width, hole-1, hole+1]) {
      if (next < 0 || next > end || locked.has(next) ||
        (Math.abs(next-hole) === 1 && Math.floor(next/width) !== Math.floor(hole/width))) continue;
      const moved = tracked.map(i => i === next ? hole : i);
      const key = next + ":" + moved.join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      const move = first < 0 ? next : first;
      if (goal.every((i, j) => i === moved[j])) return {
        prompt: "Work towards " + place(goal[0], width) + (goal.length === 1 ? "." : " with the highlighted pieces together."),
        targets: start, moreTargets: [move],
        explanation: "Slide the tile at " + place(move, width) + " into the gap. " +
          (depth ? "This begins a " + (depth + 1) + "-slide route that positions " + (goal.length === 1 ? "the tile." : "the group.") : "This completes that step."),
      };
      queue.push({ hole: next, tracked: moved, first: move, depth: depth + 1 });
    }
  }
  return { prompt: "No short route found. Keep the finished rows intact and work the last two tiles together.", targets: start };
}

export function jigsawHint(tiles: JigsawPiece[], width: number, height: number, group: (id: string) => unknown,
  anchored: Set<string>, selected: string | null): Hint {
  const byId = new Map(tiles.map(t => [t.id, t]));
  const loose = tiles.filter(t => !anchored.has(t.id));
  const candidates = selected && byId.has(selected) && !anchored.has(selected) ? [byId.get(selected)!, ...loose] : loose;
  for (const t of candidates) {
    const area = (t.row < height/2 ? "upper" : "lower") + (t.column < width/2 ? " left" : " right");
    const edge = t.edges.find(e => !e.boundary && e.specialGeometry?.kind !== "removed" &&
      byId.has(e.neighborPieceId) && group(e.neighborPieceId) !== group(t.id));
    const mate = edge?.neighborPieceId ? byId.get(edge.neighborPieceId) : undefined;
    if (!mate || !edge) continue;
    return { prompt: "Look at the " + edge.side + " edge of piece " + (t.solvedIndex + 1) + ".",
      targets: [t.solvedIndex], moreTargets: [t.solvedIndex, mate.solvedIndex],
      steps: ["Compare it with the " + area + " part of the reference."],
      explanation: "Match that edge to piece " + (mate.solvedIndex + 1) + ". Both are highlighted." };
  }
  const piece = loose[0];
  return piece ? { prompt: "Compare piece " + (piece.solvedIndex + 1) + " with the frame.", targets: [piece.solvedIndex],
    explanation: "Its picture belongs near " + place(piece.solvedIndex, width) + "." } : { prompt: "All pieces are anchored." };
}
