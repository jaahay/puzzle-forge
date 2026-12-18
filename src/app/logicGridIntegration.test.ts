import { describe, expect, it } from "vitest";
import { generateLogicGrid } from "../games/logicGrid/generate";
import { isGridPuzzleSolved } from "../interactions/gridChecking";
import { needsAbandonmentConfirmation } from "./abandonmentPolicy";
import { resolveDailyResource } from "./dailyResource";
import { generatedPuzzleMatchesIdentity } from "./generationIdentity";
import { decodeGenerationId, encodeGenerationId } from "./puzzleResourceIdentity";
import { buildPersistedPuzzleSession, restorePuzzleSessionFromPersisted, type PuzzleSession } from "./session";
import { supportsGridActionHistory } from "./useGridController";

describe("Logic Grid platform integration", () => {
  it("round trips Daily settings and requires a unique solution", () => {
    const daily=resolveDailyResource("logic-grid","2026-12-18","?size=3x4&difficulty=hard");
    if (!daily.ok) throw Error("Daily should resolve");
    expect(daily.identity).toMatchObject({width:3,height:4,difficulty:"Hard",requireUniqueSolution:true});
    const encoded=encodeGenerationId(daily.identity);
    expect(decodeGenerationId("logic-grid",encoded)).toMatchObject({ok:true,identity:{width:3,height:4,difficulty:"Hard",requireUniqueSolution:true,seed:daily.identity.seed,provenance:daily.identity.provenance}});
    const puzzle=generateLogicGrid(daily.identity);
    expect(generatedPuzzleMatchesIdentity(puzzle,{...daily.identity,provenance:undefined})).toBe(true);
    expect(generatedPuzzleMatchesIdentity(puzzle,{...daily.identity,provenance:undefined,difficulty:"Easy"})).toBe(false);
    expect(resolveDailyResource("logic-grid","2026-12-18","?unique=false").ok).toBe(false);
  });

  it("restores explicit marks and rejects corrupt or unrelated progress", () => {
    const request={puzzleId:"logic-grid" as const,width:4,height:4,seed:"restore"};
    const puzzle=generateLogicGrid(request);
    const cells=puzzle.cells.map((c,i)=>({...c,value:i===0?"yes":i===1?"no":""}));
    const session:PuzzleSession={kind:"grid",puzzle,progress:{kind:"grid",cells,checkedClues:[0,2],selectedCell:null}};
    const persisted=buildPersistedPuzzleSession({puzzleId:"logic-grid",generationId:"test"},session)!;
    const restored=restorePuzzleSessionFromPersisted(persisted,puzzle);
    if(restored?.kind!=="grid" || persisted.progress.kind!=="grid") throw Error("Expected grid");
    expect(restored.progress.cells).toEqual(cells);
    expect(restored.progress.checkedClues).toEqual([0,2]);
    persisted.progress.checkedClues = [puzzle.logicScenario!.clues.length];
    expect(restorePuzzleSessionFromPersisted(persisted,puzzle)).toBeNull();
    persisted.progress.checkedClues = [];
    const replacement=generateLogicGrid({...request,seed:"replacement"});
    expect(restorePuzzleSessionFromPersisted(persisted,{...replacement,seed:puzzle.seed,id:puzzle.id})).toBeNull();
    persisted.progress.cells[0].value="3";
    expect(restorePuzzleSessionFromPersisted(persisted,puzzle)).toBeNull();
    expect(supportsGridActionHistory("logic-grid")).toBe(true);
    const runtime=(gridCells:typeof cells)=>({gridCells,cardStacks:null,solitaireStats:null,jigsawAssembly:null,workspaceProgress:null});
    expect(needsAbandonmentConfirmation(puzzle,runtime(cells))).toBe(true);
    expect(needsAbandonmentConfirmation(puzzle,{...runtime(puzzle.cells),checkedClues:[0]})).toBe(true);
    const solved=puzzle.cells.map((c,i)=>({...c,value:c.row<puzzle.width&&puzzle.answerKey![i]==="yes"?"yes":""}));
    expect(isGridPuzzleSolved(puzzle,solved)).toBe(true);
    expect(needsAbandonmentConfirmation(puzzle,runtime(solved))).toBe(false);
  });
});
