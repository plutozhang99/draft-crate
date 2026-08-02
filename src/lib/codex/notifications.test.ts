import { describe, expect, it } from "vitest";

import { terminalTurnError } from "./notifications";

describe("terminalTurnError", () => {
  it("continues waiting when Codex says it will retry", () => {
    expect(
      terminalTurnError({
        willRetry: true,
        error: { message: "Transient upstream failure" },
      }),
    ).toBeNull();
  });

  it("reads the nested TurnError message for a terminal failure", () => {
    const error = terminalTurnError({
      willRetry: false,
      error: { message: "Authentication expired", additionalDetails: "Sign in again" },
    });

    expect(error?.code).toBe("CODEX_TURN_FAILED");
    expect(error?.message).toBe("Authentication expired");
    expect(error?.details).toEqual({ additionalDetails: "Sign in again", willRetry: false });
  });
});
