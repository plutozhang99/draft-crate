import { describe, expect, it } from "vitest";

import { CodexError, isGlobalCodexError } from "./errors";

describe("isGlobalCodexError", () => {
  it("treats account, model, process, protocol, and RPC failures as global", () => {
    expect(isGlobalCodexError(new CodexError("CODEX_NOT_AUTHENTICATED", "login"))).toBe(true);
    expect(isGlobalCodexError(new CodexError("CODEX_MODEL_UNAVAILABLE", "model"))).toBe(true);
    expect(isGlobalCodexError(new CodexError("CODEX_EXITED", "exit"))).toBe(true);
    expect(isGlobalCodexError(new CodexError("CODEX_RPC_ERROR", "rpc"))).toBe(true);
  });

  it("keeps ordinary per-item turn/output failures local", () => {
    expect(isGlobalCodexError(new CodexError("CODEX_TURN_FAILED", "one item"))).toBe(false);
    expect(isGlobalCodexError(new CodexError("CODEX_INVALID_OUTPUT", "one item"))).toBe(false);
    expect(isGlobalCodexError(new CodexError("CODEX_TIMEOUT", "one item"))).toBe(false);
  });

  it("allows a phase wrapper to mark an otherwise local code as global", () => {
    expect(
      isGlobalCodexError(
        new CodexError("CODEX_TIMEOUT", "thread start timeout", { scope: "global" }),
      ),
    ).toBe(true);
  });
});
