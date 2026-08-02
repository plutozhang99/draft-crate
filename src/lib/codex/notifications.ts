import { CodexError } from "./errors";
import type { JsonObject } from "./types";

export function terminalTurnError(params: JsonObject): CodexError | null {
  if (params.willRetry === true) return null;

  const nested =
    params.error && typeof params.error === "object"
      ? (params.error as Record<string, unknown>)
      : {};
  const message =
    typeof nested.message === "string" && nested.message.trim()
      ? nested.message
      : "Codex reported a turn error.";
  const additionalDetails =
    typeof nested.additionalDetails === "string" ? nested.additionalDetails : undefined;

  return new CodexError("CODEX_TURN_FAILED", message, {
    additionalDetails,
    willRetry: false,
  });
}
