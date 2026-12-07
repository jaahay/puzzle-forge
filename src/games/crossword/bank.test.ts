import { afterEach, describe, expect, it, vi } from "vitest";

const record = (answer: string) => ({ answer, senses: [{ meaning: "Fixture", topics: ["test"], clues: ["Fixture clue"] }] });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("Crossword length-specific assets", () => {
  it("loads only requested lengths, reuses indexes and is independent of previous requests", async () => {
    const fetchBank = vi.fn(async (url: string) => {
      const length = Number(url.match(/(\d+)\.json$/)?.[1]);
      return new Response(JSON.stringify([record("A".repeat(length))]));
    });
    vi.stubGlobal("fetch", fetchBank);
    const { loadCrosswordBank } = await import("./bank");
    const compact = await loadCrosswordBank(5, 5);
    expect([...compact.byLength.keys()]).toEqual([3, 4, 5]);
    const wider = await loadCrosswordBank(7, 5);
    expect([...wider.byLength.keys()]).toEqual([3, 4, 5, 6, 7]);
    expect(wider.domain(3)).toBe(compact.domain(3));
    const next = await loadCrosswordBank(5, 5);
    expect([...next.byLength.keys()]).toEqual([3, 4, 5]);
    expect(next.domain(3)).toBe(compact.domain(3));
    expect(fetchBank.mock.calls.map(([url]) => Number(url.match(/(\d+)\.json$/)?.[1]))).toEqual([3, 4, 5, 6, 7]);
  });

  it("retries a failed length without discarding successful lengths", async () => {
    let fail = true;
    const fetchBank = vi.fn(async (url: string) => {
      const length = Number(url.match(/(\d+)\.json$/)?.[1]);
      return new Response(JSON.stringify([record("A".repeat(length === 5 && fail ? 4 : length))]));
    });
    vi.stubGlobal("fetch", fetchBank);
    const { loadCrosswordBank } = await import("./bank");
    await expect(loadCrosswordBank(5, 5)).rejects.toThrow("incorrect answer length");
    fail = false;
    expect([...(await loadCrosswordBank(5, 5)).byLength.keys()]).toEqual([3, 4, 5]);
    expect(fetchBank).toHaveBeenCalledTimes(4);
  });
});
