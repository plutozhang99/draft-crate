export type CodexErrorCode =
  | "CODEX_UNAVAILABLE"
  | "CODEX_START_FAILED"
  | "CODEX_EXITED"
  | "CODEX_PROTOCOL_ERROR"
  | "CODEX_RPC_ERROR"
  | "CODEX_TIMEOUT"
  | "CODEX_NOT_AUTHENTICATED"
  | "CODEX_MODEL_UNAVAILABLE"
  | "CODEX_INVALID_OUTPUT"
  | "CODEX_TURN_FAILED";

export class CodexError extends Error {
  readonly code: CodexErrorCode;
  readonly details?: unknown;

  constructor(code: CodexErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "CodexError";
    this.code = code;
    this.details = details;
  }
}

export function isCodexError(value: unknown): value is CodexError {
  return value instanceof CodexError;
}

const GLOBAL_CODEX_ERROR_CODES = new Set<CodexErrorCode>([
  "CODEX_UNAVAILABLE",
  "CODEX_START_FAILED",
  "CODEX_EXITED",
  "CODEX_PROTOCOL_ERROR",
  "CODEX_RPC_ERROR",
  "CODEX_NOT_AUTHENTICATED",
  "CODEX_MODEL_UNAVAILABLE",
]);

export function isGlobalCodexError(value: unknown): value is CodexError {
  if (!isCodexError(value)) return false;
  if (GLOBAL_CODEX_ERROR_CODES.has(value.code)) return true;
  return (
    Boolean(value.details) &&
    typeof value.details === "object" &&
    (value.details as { scope?: unknown }).scope === "global"
  );
}
