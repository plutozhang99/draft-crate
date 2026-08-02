import { describe, expect, it } from "vitest";
import { isBaseReady, needsAttention, type ListingItem } from "./contracts";

const completeItem = {
  analysisStatus: "complete",
  identityConfirmed: true,
  priceConfirmed: true,
  conditionConfirmed: true,
  excluded: false,
  warnings: [],
} as unknown as ListingItem;

describe("review readiness", () => {
  it("marks a fully confirmed item ready", () => {
    expect(isBaseReady(completeItem)).toBe(true);
    expect(needsAttention(completeItem)).toBe(false);
  });

  it("keeps warnings visible after confirmation", () => {
    expect(needsAttention({ ...completeItem, warnings: ["Facebook data is limited"] })).toBe(true);
  });

  it("does not put excluded items in the attention queue", () => {
    expect(needsAttention({ ...completeItem, priceConfirmed: false, excluded: true })).toBe(false);
  });
});
