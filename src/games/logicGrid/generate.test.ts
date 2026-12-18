import { describe, expect, it } from "vitest";
import { generateLogicGrid } from "./generate";
import { describeClue, enumerateWorlds, matches, matrixPairs, satisfies } from "./model";
import { analyzeLogicMarks, derivedLogicMarks, incorrectLogicMarks, isLogicGridSolved, isLogicMark } from "./rules";
import type { PuzzleDifficulty } from "../../catalog/types";

describe("relational logic grids", () => {
  it("proves unique worlds and retains the same scenario and solution for the same identity", () => {
    for (const width of [3,4]) for (const height of [3,4]) {
      for (const difficulty of ["Easy","Medium","Hard","Expert"] as PuzzleDifficulty[]) {
        for (const seed of ["first","second","third"]) {
          const request = {puzzleId:"logic-grid" as const,width,height,difficulty,seed};
          const puzzle = generateLogicGrid(request);
          const scenario = puzzle.logicScenario!;
          expect(new Set(scenario.categories.flatMap(c => c.items)).size).toBe(width * height);
          expect(puzzle.uniqueSolution).toBe(true);
          const solutions = enumerateWorlds(width,height).filter(w => scenario.clues.every(c => satisfies(w,c)));
          expect(solutions).toHaveLength(1);
          expect(puzzle.answerKey).toEqual(matrixPairs(width,height).map(pair => matches(solutions[0],pair) ? "yes" : "no"));
          expect(new Set(scenario.clues.map(c=>c.kind))).toEqual(new Set(["match","exclude","before","conditional"]));
          expect(scenario.clues.every(c => describeClue(scenario,width,c).endsWith("."))).toBe(true);
          const regenerated = generateLogicGrid(request);
          expect(regenerated.logicScenario).toEqual(scenario);
          expect(regenerated.checksum).toBe(puzzle.checksum);
        }
      }
    }
  });

  it("pauses inference for inconsistent matches or impossible exclusions", () => {
    const puzzle = generateLogicGrid({puzzleId:"logic-grid",width:3,height:3,seed:"conflict"});
    const cells = puzzle.cells.map(c => ({...c}));
    const mark = (a:number,b:number,value:string) => { cells.find(c=>c.row===a && c.column===b)!.value=value; };
    mark(0,3,"yes"); mark(3,6,"yes"); mark(0,6,"no");
    expect(analyzeLogicMarks(puzzle,cells)).toEqual({conflict:true,marks:cells.map(c=>c.value)});
    mark(0,6,"");
    expect(analyzeLogicMarks(puzzle,cells).conflict).toBe(false);
    mark(0,3,"no"); mark(0,4,"no"); mark(0,5,"no");
    expect(analyzeLogicMarks(puzzle,cells).conflict).toBe(true);
  });

  it("infers matches and exclusions only from player marks; no manual cross-fill needed", () => {
    const puzzle = generateLogicGrid({puzzleId:"logic-grid",width:4,height:4,seed:"deduction"});
    expect(isLogicGridSolved(puzzle,puzzle.cells)).toBe(false);
    expect(derivedLogicMarks(puzzle,puzzle.cells).every(v=>v==="")).toBe(true);
    const anchor = puzzle.cells.map((c,i) => ({...c,value:c.row < puzzle.width && puzzle.answerKey![i] === "yes" ? "yes" : ""}));
    expect(derivedLogicMarks(puzzle,anchor)).toEqual(puzzle.answerKey);
    expect(isLogicGridSolved(puzzle,anchor)).toBe(true);
    const bad = anchor.findIndex((_,i)=>puzzle.answerKey![i]==="no");
    anchor[bad].value="yes";
    expect(incorrectLogicMarks(puzzle,anchor)).toEqual([bad]);
    expect(isLogicGridSolved(puzzle,anchor)).toBe(false);
    expect(derivedLogicMarks(puzzle,anchor)).toEqual(anchor.map(c=>c.value));
    expect(["yes","no",""].every(isLogicMark)).toBe(true);
    expect(isLogicMark("7")).toBe(false);
  });
});
