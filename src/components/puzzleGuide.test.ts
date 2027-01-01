import { describe, expect, it } from "vitest";
import { puzzleIds } from "../app/sessionConstants";
import { appRoutePath, parseAppRoute } from "../app/routes";
import { guideEntries, quickRules } from "./puzzleGuide";

describe("Guide", () => {
  it("distinguishes the index and unknown entries", () => {
    expect(parseAppRoute("/guide")).toEqual({ kind: "guide" });
    expect(parseAppRoute("/guide/unknown").kind).toBe("not-found");
    expect(parseAppRoute("/guide/sudoku/today").kind).toBe("not-found");
  });

  it("uses the current board size and Sudoku ruleset", () => {
    const board = {
      kind: "grid", id: "test", title: "Test", seed: "1",
      checksum: "test", createdAt: "today", width: 4, height: 4,
    } as const;
    expect(quickRules("calcudoku", { ...board, cells: [], puzzleId: "calcudoku" })).toContain("1 to 4");
    expect(quickRules("sudoku", {
      ...board, cells: [], width: 9, height: 9, puzzleId: "sudoku", sudokuVariation: "diagonal",
    })).toContain("both main diagonals");
  });

  it.each(puzzleIds)("provides a direct reference for %s", id => {
    const route = { kind: "guide", puzzleId: id } as const;
    expect(parseAppRoute(appRoutePath(route))).toEqual(route);
    expect(quickRules(id)).toBeTruthy();
    expect(guideEntries[id].controls).toBeTruthy();
    expect(guideEntries[id].example).toBeTruthy();
  });
});
