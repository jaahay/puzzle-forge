export type LogicCategory = { label: string; items: string[] };
export type Relation = readonly [number, number];
export type LogicClue =
  | { kind: "match" | "exclude" | "before"; pair: Relation }
  | { kind: "conditional"; ifPair: Relation; thenPair: Relation };
export type LogicScenario = { title: string; premise: string; categories: LogicCategory[]; clues: LogicClue[] };
export type World = readonly number[];

// Entities are flattened category/item indices. A world maps each entity to a
// position in the ordered first category, with one bijection per category.
export const matches = (world: World, pair: Relation) => world[pair[0]] === world[pair[1]];
export const satisfies = (world: World, clue: LogicClue): boolean => {
  switch (clue.kind) {
    case "match": return matches(world, clue.pair);
    case "exclude": return !matches(world, clue.pair);
    case "before": return world[clue.pair[0]] < world[clue.pair[1]];
    case "conditional": return !matches(world, clue.ifPair) || matches(world, clue.thenPair);
  }
};

export const enumerateWorlds = (size: number, categories: number): World[] => {
  const permutations: number[][] = [];
  const permute = (prefix: number[], rest: number[]) => {
    if (!rest.length) { permutations.push(prefix); return; }
    rest.forEach((v, i) => permute([...prefix, v], rest.filter((_, j) => i !== j)));
  };
  const order = Array.from({ length: size }, (_, i) => i);
  permute([], order);
  let worlds: World[] = [order];
  for (let category = 1; category < categories; category++) {
    worlds = worlds.flatMap(world => permutations.map(p => [...world, ...p]));
  }
  return worlds;
};

export const entityLabel = (scenario: LogicScenario, size: number, entity: number) =>
  scenario.categories[Math.floor(entity / size)].items[entity % size];

export const describeClue = (scenario: LogicScenario, size: number, clue: LogicClue) => {
  const label = (entity: number) => '“' + entityLabel(scenario, size, entity) + '”';
  const relation = ([a, b]: Relation) => label(a) + " and " + label(b) + " belong to the same event";
  switch (clue.kind) {
    case "match": return relation(clue.pair) + ".";
    case "exclude": return label(clue.pair[0]) + " and " + label(clue.pair[1]) + " belong to different events.";
    case "before": return "The event involving " + label(clue.pair[0]) + " was earlier than the one involving " + label(clue.pair[1]) + ".";
    case "conditional": return "If " + relation(clue.ifPair) + ", then " + relation(clue.thenPair) + ".";
  }
};

export const matrixPairs = (size: number, categories: number): Relation[] => {
  const pairs: Relation[] = [];
  for (let a = 0; a < categories; a++) for (let b = a + 1; b < categories; b++) {
    for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) pairs.push([a * size + i, b * size + j]);
  }
  return pairs;
};
