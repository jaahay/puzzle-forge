import { describe, expect, it } from "vitest";
import { createRandom } from "../shared";
import { buildCrosswordTopology, type CrosswordAnswer } from "./model";
import { areNearDuplicateCrosswordAnswers, fillCrosswordTopology, generateCrosswordTopologies } from "./construction";

const record = (answer: string): CrosswordAnswer => ({
  answer,
  senses: [{ meaning: "Test fixture", topics: ["test"], clues: ["Test clue"] }],
});
const byLength = (answers: readonly string[]) => {
  const map = new Map<number, CrosswordAnswer[]>();
  for (const answer of answers) {
    const records = map.get(answer.length) ?? [];
    records.push(record(answer));
    map.set(answer.length, records);
  }
  return map;
};

describe("Rectangular Crossword construction", () => {
  it("fills a rectangular, fully checked layout using approved-length candidates", () => {
    const topology = buildCrosswordTopology([
      "#...#", "....#", ".....", ".....", "#....", "#...#",
    ]);
    // A known compatible spelling inventory from the construction investigation.
    const bank = byLength(["TOR", "TAILOR", "ONSALE", "RELIEF", "MANE", "MAP", "AISLE", "END", "PLAIN", "OLED", "REF"]);
    const result = fillCrosswordTopology(topology, bank, { remaining: 100_000 });
    expect(result).not.toBeNull();
    const fill = result!;
    expect(fill.solution).toHaveLength(30);
    expect(fillCrosswordTopology(topology, bank, { remaining: 100_000 })).toEqual(fill);
    topology.entries.forEach((entry, index) => {
      expect(entry.cells.map(cell => fill.solution[cell]).join("")).toBe(fill.answers[index].answer);
    });
    expect(new Set(fill.answers.map(value => value.answer)).size).toBe(topology.entries.length);
    expect(fill.answers.some((value, index) =>
      fill.answers.slice(index + 1).some(other => areNearDuplicateCrosswordAnswers(value.answer, other.answer)))).toBe(false);
    expect([...fill.solution].map(letter => letter === "#")).toEqual(topology.blocks);
  });

  it("fails explicitly for missing domains, incompatible crossings and exhausted work", () => {
    const topology = buildCrosswordTopology(["...", "...", "..."]);
    expect(fillCrosswordTopology(topology, byLength(["AAA", "BBB"]), { remaining: 10_000 })).toBeNull();
    expect(fillCrosswordTopology(topology, byLength(["CAT", "DOG", "PIG", "HEN", "COW", "EMU"]), { remaining: 0 })).toBeNull();
    expect(fillCrosswordTopology(topology, byLength(["FOUR"]), { remaining: 10_000 })).toBeNull();
    // There are enough distinct entries, but they cannot cross consistently.
    expect(fillCrosswordTopology(topology, byLength(["AAA", "BBB", "CCC", "DDD", "EEE", "FFF"]), { remaining: 10_000 })).toBeNull();
  });

  it("creates deterministic valid candidate geometries for even and rectangular sizes", () => {
    const lengths = new Set(Array.from({ length: 13 }, (_, index) => index + 3));
    for (const [width, height] of [[5, 6], [6, 7], [7, 6], [8, 9], [12, 15]]) {
      const make = () => generateCrosswordTopologies(width, height, lengths, createRandom("geometry")).next().value;
      const topology = make();
      expect(topology).toBeDefined();
      expect(topology).toEqual(make());
      expect(topology.width).toBe(width);
      expect(topology.height).toBe(height);
      const rows = Array.from({ length: height }, (_, row) =>
        topology.blocks.slice(row * width, (row + 1) * width).map((block: boolean) => block ? "#" : ".").join(""));
      expect(buildCrosswordTopology(rows)).toEqual(topology);
      expect(topology.blocks.some(Boolean)).toBe(true);
    }
  });

  it("does not return geometries with unsupported entry lengths", () => {
    expect([...generateCrosswordTopologies(6, 7, new Set([20]), createRandom("unsupported"), 8)]).toEqual([]);
  });
});
