import { beforeEach, describe, expect, it, vi } from "vitest";
import { findCrosswordFill } from "./construction";
import { generateCrossword } from "./generate";
import { buildCrosswordTopology } from "./model";

// Exercise orchestration independently of the cost of finding a real fill.
// The actual constraint solver and generated boards are tested separately.
vi.mock("./construction", async importOriginal => ({
  ...await importOriginal<typeof import("./construction")>(),
  findCrosswordFill: vi.fn(),
}));

const fill = vi.mocked(findCrosswordFill);
const fixture = (width: number, height: number) => {
  const topology = buildCrosswordTopology(Array.from({ length: height }, () => ".".repeat(width)));
  const solution = Array.from({ length: width * height }, (_, cell) =>
    String.fromCharCode(65 + cell % 26)).join("");
  const answers = topology.entries.map(entry => {
    const answer = entry.cells.map(cell => solution[cell]).join("");
    return { answer, senses: [{ clues: ["Fixture clue for " + answer] }] };
  });
  return { topology, solution, answers };
};

describe("Crossword composition work allowance", () => {
  beforeEach(() => { fill.mockReset(); });

  it.each([
    { width: 8, height: 8, primary: 42_000_000, optional: 12_000_000, spent: 7_000_000 },
    { width: 10, height: 10, primary: 180_000_000, optional: 48_000_000, spent: 30_000_000 },
  ])("shares optional work across challengers at $width × $height", ({ width, height, primary, optional, spent }) => {
    const candidate = fixture(width, height);
    fill.mockImplementationOnce((_topologies, _source, budget) => {
      expect(budget.remaining).toBe(primary);
      budget.remaining -= 1_000_000;
      return candidate;
    }).mockImplementationOnce((_topologies, _source, budget) => {
      expect(budget.remaining).toBe(optional);
      budget.remaining -= spent;
      return null;
    }).mockImplementationOnce((_topologies, _source, budget) => {
      expect(budget.remaining).toBe(optional - spent);
      budget.remaining = 0;
      return null;
    });
    const result = generateCrossword("shared-allowance", width, height, candidate.answers);
    expect(fill).toHaveBeenCalledTimes(3);
    expect(result.solution).toBe(candidate.solution);
    expect(result.checksum).toBe(JSON.stringify(["crossword", width, height, candidate.solution]));
  });

  it("includes anchor searches in the same allowance", () => {
    const candidate = fixture(15, 15);
    fill.mockImplementationOnce((_topologies, _source, budget) => {
      expect(budget.remaining).toBe(180_000_000);
      budget.remaining -= 1_000_000;
      return candidate;
    }).mockImplementationOnce((_topologies, _source, budget) => {
      expect(budget.remaining).toBe(48_000_000);
      budget.remaining -= 30_000_000;
      return null;
    }).mockImplementationOnce((_topologies, _source, budget) => {
      expect(budget.remaining).toBe(18_000_000);
      budget.remaining = 0;
      return null;
    });
    expect(generateCrossword("anchor-allowance", 15, 15, candidate.answers).solution).toBe(candidate.solution);
    expect(fill).toHaveBeenCalledTimes(3);
  });

  it("does not expand the remaining primary allowance", () => {
    const candidate = fixture(8, 8);
    fill.mockImplementationOnce((_topologies, _source, budget) => {
      expect(budget.remaining).toBe(42_000_000);
      budget.remaining = 2_000_000;
      return candidate;
    }).mockImplementationOnce((_topologies, _source, budget) => {
      expect(budget.remaining).toBe(2_000_000);
      budget.remaining = 0;
      return null;
    });
    expect(generateCrossword("remaining-allowance", 8, 8, candidate.answers).solution).toBe(candidate.solution);
    expect(fill).toHaveBeenCalledTimes(2);
  });

  it("preserves the full failed-primary recovery allowance", () => {
    const candidate = fixture(8, 8);
    fill.mockImplementationOnce((_topologies, _source, budget) => {
      expect(budget.remaining).toBe(42_000_000);
      budget.remaining = 0;
      return null;
    }).mockImplementationOnce((_topologies, _source, budget) => {
      expect(budget.remaining).toBe(42_000_000);
      budget.remaining -= 1_000_000;
      return candidate;
    });
    expect(generateCrossword("recovery-allowance", 8, 8, candidate.answers).solution).toBe(candidate.solution);
    expect(fill).toHaveBeenCalledTimes(2);
  });
});
