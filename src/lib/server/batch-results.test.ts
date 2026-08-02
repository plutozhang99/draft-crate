import { describe, expect, it } from "vitest";

import type { ListingItem } from "../contracts";
import { ApiRouteError } from "./api";
import { requireSomeAnalysisSuccess } from "./batch-results";

const complete = { analysisStatus: "complete" } as ListingItem;
const failed = { analysisStatus: "failed" } as ListingItem;

describe("analysis batch results", () => {
  it("keeps partial failures successful and reports a summary", () => {
    expect(requireSomeAnalysisSuccess([complete, failed], [])).toEqual({
      total: 2,
      succeeded: 1,
      failed: 1,
    });
  });

  it("throws a non-2xx route error when every item failed", () => {
    try {
      requireSomeAnalysisSuccess([failed, failed], [".DS_Store"]);
      throw new Error("Expected requireSomeAnalysisSuccess to throw");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiRouteError);
      expect((error as ApiRouteError).code).toBe("ALL_ITEMS_FAILED");
      expect((error as ApiRouteError).status).toBe(502);
      expect((error as ApiRouteError).details).toMatchObject({
        summary: { total: 2, succeeded: 0, failed: 2 },
      });
    }
  });
});
