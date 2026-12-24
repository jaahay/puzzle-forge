import { afterEach, describe, expect, it, vi } from "vitest";

const record = (answer: string) => [answer, [["Fixture clue"]]];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("Crossword length-specific assets", () => {
  it("loads only requested lengths, reuses indexes and is independent of previous requests", async () => {
    const fetchBank = vi.fn(async (url: string) => {
      if (url.endsWith("/familiarity.json")) return new Response(JSON.stringify([["CAT"], ["DOG"]]));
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
    expect(next.familiarity).toBe(compact.familiarity);
    expect(wider.familiarity).toBe(compact.familiarity);
    expect([...compact.familiarity!]).toEqual([["CAT", 0], ["DOG", 1]]);
    expect(fetchBank.mock.calls.map(([url]) => url.split("/").at(-1))).toEqual(["3.json", "4.json", "5.json", "familiarity.json", "6.json", "7.json"]);
  });

  it("retries a failed length without discarding successful lengths", async () => {
    let fail = true;
    const fetchBank = vi.fn(async (url: string) => {
      if (url.endsWith("/familiarity.json")) return new Response(JSON.stringify([["CAT"], ["DOG"]]));
      const length = Number(url.match(/(\d+)\.json$/)?.[1]);
      return new Response(JSON.stringify([record("A".repeat(length === 5 && fail ? 4 : length))]));
    });
    vi.stubGlobal("fetch", fetchBank);
    const { loadCrosswordBank } = await import("./bank");
    await expect(loadCrosswordBank(5, 5)).rejects.toThrow("incorrect answer length");
    fail = false;
    expect([...(await loadCrosswordBank(5, 5)).byLength.keys()]).toEqual([3, 4, 5]);
    expect(fetchBank).toHaveBeenCalledTimes(5);
  });

  it("retries a failed familiarity asset while retaining successful lengths", async () => {
    let fail = true;
    const fetchBank = vi.fn(async (url: string) => {
      if (url.endsWith("/familiarity.json")) return new Response(JSON.stringify(fail ? [["CAT"], ["CAT"]] : [["CAT"], ["DOG"]]));
      const length = Number(url.match(/(\d+)\.json$/)?.[1]);
      return new Response(JSON.stringify([record("A".repeat(length))]));
    });
    vi.stubGlobal("fetch", fetchBank);
    const { loadCrosswordBank } = await import("./bank");
    await expect(loadCrosswordBank(5, 5)).rejects.toThrow("Malformed Crossword familiarity asset");
    fail = false;
    expect([...(await loadCrosswordBank(5, 5)).familiarity!]).toEqual([["CAT", 0], ["DOG", 1]]);
    expect(fetchBank).toHaveBeenCalledTimes(5);
  });
});
