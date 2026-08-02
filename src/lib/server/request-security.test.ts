import { describe, expect, it } from "vitest";

import { ApiRouteError } from "./api";
import { assertLocalRequest } from "./request-security";

function localRequest(origin?: string, host = "127.0.0.1:3000") {
  const headers = new Headers({ host });
  if (origin) headers.set("origin", origin);
  return new Request("http://localhost:3000/api/auth/status", { headers });
}

describe("assertLocalRequest", () => {
  it("accepts the browser origin when Next canonicalizes request.url to localhost", () => {
    expect(() =>
      assertLocalRequest(localRequest("http://127.0.0.1:3000")),
    ).not.toThrow();
  });

  it("rejects a different port or a non-local origin", () => {
    for (const origin of ["http://127.0.0.1:4000", "https://example.com"]) {
      try {
        assertLocalRequest(localRequest(origin));
        throw new Error("expected request to be rejected");
      } catch (error) {
        expect(error).toBeInstanceOf(ApiRouteError);
        expect((error as ApiRouteError).code).toBe("CROSS_ORIGIN_BLOCKED");
      }
    }
  });
});
