import type { GridGeneratedPuzzle, PuzzleGenerationParams } from "../../catalog/types";
import { createGeneratedPuzzle, createRandom, normalizeDimension, normalizeSeed } from "../shared";
import { describeClue, enumerateWorlds, matches, matrixPairs, satisfies, type LogicClue, type LogicCategory, type LogicScenario, type Relation } from "./model";

const themes = [
  { title: "Gallery openings", event: "gallery visits", categories: [
    {label:"Visitor", items:["Avery","Blake","Casey","Drew","Ellis","Frankie","Harper","Jordan"]},
    {label:"Gallery",items:["Atrium","Loft","Annex","Pavilion","Studio","Vault","Terrace","Hall"]},
    {label:"Artwork",items:["Mosaic","Portrait","Bronze","Collage","Print","Tapestry","Vase","Watercolor"]},
  ]},
  { title: "Market morning", event: "market purchases", categories: [
    {label:"Shopper",items:["Amir","Bea","Cleo","Dante","Esme","Felix","Gia","Hugo"]},
    {label:"Stall",items:["Fern","Willow","Cedar","Oak","Helm","Reed","Birch","Elm"]},
    {label:"Purchase",items:["Honey","Bread","Peaches","Tulips","Jam","Cheese","Olives","Apples"]},
  ]},
  { title: "Island excursions", event: "excursions", categories: [
    {label:"Guide",items:["Iris","Jonah","Kai","Lena","Maya","Noah","Omar","Pia"]},
    {label:"Destination",items:["Cove","Cliffs","Lagoon","Dunes","Reef","Marsh","Grove","Pier"]},
    {label:"Equipment",items:["Compass","Map","Camera","Rope","Lantern","Radio","Flask","Tripod"]},
  ]},
  { title: "Festival schedule", event: "festival sessions", categories: [
    {label:"Host",items:["Ravi","Sofia","Tess","Uma","Vera","Wes","Yara","Zane"]},
    {label:"Venue",items:["Barn","Garden","Library","Theater","Courtyard","Lounge","Pavilion","Studio"]},
    {label:"Activity",items:["Poetry","Dance","Jazz","Pottery","Painting","Drama","Chess","Cooking"]},
  ]},
];

const shuffle = <T,>(values: readonly T[], random: () => number): T[] => {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

export const generateLogicGrid = ({ seed, width, height, difficulty = "Medium" }: PuzzleGenerationParams): GridGeneratedPuzzle => {
  seed = normalizeSeed(seed);
  width = normalizeDimension(width, 4, 3, 4); // items per category
  height = normalizeDimension(height, 4, 3, 4); // categories including ordered time
  const random = createRandom(JSON.stringify(["logic-grid", seed, width, height, difficulty]));
  const theme = themes[Math.floor(random() * themes.length)];
  const categories: LogicCategory[] = [
    { label: "Time", items: ["9 AM", "10 AM", "11 AM", "Noon"].slice(0, width) },
    ...theme.categories.slice(0, height - 1).map(c => ({ label: c.label, items: shuffle(c.items, random).slice(0, width) })),
  ];
  const scenario: LogicScenario = {
    title: theme.title,
    premise: `There were ${width} ${theme.event}, one at each time. Every item in each category belongs to exactly one event. Earlier means an earlier time slot. Match the items belonging to the same event.`,
    categories, clues: [],
  };
  const worlds = enumerateWorlds(width, height);
  const solution = worlds[Math.floor(random() * worlds.length)];
  const pairs = matrixPairs(width, height);
  const direct: LogicClue[] = pairs.map(pair => ({ kind: matches(solution, pair) ? "match" : "exclude", pair }));
  const before: LogicClue[] = [];
  for (let a = width; a < solution.length; a++) for (let b = a + 1; b < solution.length; b++) {
    if (Math.floor(a / width) === Math.floor(b / width) || solution[a] === solution[b]) continue;
    before.push({ kind:"before", pair: solution[a] < solution[b] ? [a,b] : [b,a] });
  }
  // Independent relational statements keep the implication meaningful:
  // no shared entity, tautology, or comparison with itself.
  const conditional: LogicClue[] = [];
  for (const a of shuffle(pairs, random)) {
    const b = shuffle(pairs, random).find(p => !p.some(e => a.includes(e)) &&
      matches(solution, a) === matches(solution, p));
    if (b) conditional.push({ kind:"conditional", ifPair:a, thenPair:b });
    if (conditional.length >= 48) break;
  }
  let remaining = worlds;
  const clues: LogicClue[] = [];
  const add = (clue: LogicClue) => {
    const filtered = remaining.filter(world => satisfies(world, clue));
    if (filtered.length >= remaining.length || !filtered.length) return false;
    clues.push(clue); remaining = filtered; return true;
  };
  // Start with diverse evidence, while all four clue forms can still reduce
  // the search space. Each accepted clue removes at least one candidate world.
  for (const pool of [conditional, before, direct.filter(c => c.kind === "exclude"), direct.filter(c => c.kind === "match")]) {
    for (const clue of shuffle(pool, random)) if (add(clue)) break;
  }
  // Favor explicit matches on easy boards, and relational eliminations on hard
  // boards. Select from short random batches rather than optimizing clue sets
  // with an unbounded search.
  const remainingPool = shuffle([...direct, ...before, ...conditional], random);
  const indirect = difficulty === "Hard" || difficulty === "Expert";
  while (remaining.length > 1) {
    let best: LogicClue | undefined;
    let bestScore = -Infinity;
    for (const clue of remainingPool.slice(0, 24)) {
      const count = remaining.reduce((n, world) => n + Number(satisfies(world, clue)), 0);
      if (count === remaining.length || count === 0) continue;
      const eliminated = 1 - count / remaining.length;
      const score = eliminated + (clue.kind === "match" ? (difficulty === "Expert" ? -.6 : indirect ? -.35 : difficulty === "Easy" ? .3 : 0) : 0);
      if (score > bestScore) { best = clue; bestScore = score; }
    }
    if (best) {
      add(best);
      remainingPool.splice(remainingPool.indexOf(best), 1);
    } else if (remainingPool.length) remainingPool.splice(0, 24);
    else {
      // Complete direct matches distinguish every pair of distinct worlds.
      const fallback = direct.find(clue => remaining.some(world => !satisfies(world, clue)));
      if (!fallback || !add(fallback)) throw new Error("Logic Grid uniqueness construction failed.");
    }
  }
  // Harder modes trim redundant clues without losing a clue family. This is
  // a structural difficulty bias, not a calibrated human solving rating.
  if (indirect) {
    for (const clue of shuffle(clues, random)) {
      if (clues.filter(c => c.kind === clue.kind).length <= 1) continue;
      const others = clues.filter(c => c !== clue);
      if (worlds.filter(w => others.every(c => satisfies(w,c))).length === 1) clues.splice(clues.indexOf(clue),1);
    }
  }
  scenario.clues = shuffle(clues, random);
  const answerKey = pairs.map(pair => matches(solution, pair) ? "yes" : "no");
  const puzzle = createGeneratedPuzzle({
    id: `logic-grid:${width}x${height}:${difficulty}:${seed}`,
    puzzleId: "logic-grid", title: "Logic Grid", seed, width, height, difficulty, uniqueSolution:true,
    cells: pairs.map(([row,column]) => ({ row,column,value:"",locked:false,tone:"empty" })), answerKey,
  });
  // Include the actual scenario, ordered clue definitions and answer, including
  // order and text (the generic cell checksum alone cannot distinguish these).
  const material = JSON.stringify([scenario, scenario.clues.map(clue => describeClue(scenario, width, clue)), answerKey]);
  let hash = 2166136261;
  for (let i=0; i<material.length; i++) hash = Math.imul(hash ^ material.charCodeAt(i), 16777619);
  return {...puzzle, logicScenario: scenario, checksum: `${puzzle.checksum}:${(hash >>> 0).toString(36)}`};
};
