import { describe, expect, it } from "vitest";

import {
  DEFAULT_ITEM_CONCURRENCY,
  mapLimit,
  MAX_ITEM_CONCURRENCY,
  normalizeItemConcurrency,
} from "./map-limit";

describe("normalizeItemConcurrency", () => {
  it("defaults to two and caps configured concurrency at four", () => {
    expect(normalizeItemConcurrency(undefined)).toBe(DEFAULT_ITEM_CONCURRENCY);
    expect(normalizeItemConcurrency("not-a-number")).toBe(DEFAULT_ITEM_CONCURRENCY);
    expect(normalizeItemConcurrency("0")).toBe(DEFAULT_ITEM_CONCURRENCY);
    expect(normalizeItemConcurrency("1")).toBe(1);
    expect(normalizeItemConcurrency("3.9")).toBe(3);
    expect(normalizeItemConcurrency("100")).toBe(MAX_ITEM_CONCURRENCY);
  });
});

describe("mapLimit", () => {
  it("preserves input order even when tasks finish out of order", async () => {
    const releases = new Map<number, () => void>();
    const resultPromise = mapLimit([0, 1, 2], 2, async (value) => {
      await new Promise<void>((resolve) => releases.set(value, resolve));
      return `item-${value}`;
    });

    await Promise.resolve();
    releases.get(1)?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(releases.has(2)).toBe(true);
    releases.get(2)?.();
    releases.get(0)?.();

    await expect(resultPromise).resolves.toEqual(["item-0", "item-1", "item-2"]);
  });

  it("never exceeds the configured concurrency", async () => {
    let active = 0;
    let peak = 0;

    await mapLimit([1, 2, 3, 4, 5, 6], 3, async (value) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 2));
      active -= 1;
      return value;
    });

    expect(peak).toBe(3);
  });

  it("caps excessive requested concurrency at four", async () => {
    let active = 0;
    let peak = 0;

    await mapLimit([1, 2, 3, 4, 5, 6, 7, 8], 99, async (value) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 2));
      active -= 1;
      return value;
    });

    expect(peak).toBe(MAX_ITEM_CONCURRENCY);
  });

  it("rejects immediately and does not schedule more work after a failure", async () => {
    const started: number[] = [];
    let releaseSecond!: () => void;
    const second = new Promise<void>((resolve) => {
      releaseSecond = resolve;
    });

    const resultPromise = mapLimit([0, 1, 2, 3], 2, async (value) => {
      started.push(value);
      if (value === 0) throw new Error("global failure");
      if (value === 1) await second;
      return value;
    });

    await expect(resultPromise).rejects.toThrow("global failure");
    expect(started).toEqual([0, 1]);
    releaseSecond();
    await Promise.resolve();
    expect(started).toEqual([0, 1]);
  });
});
