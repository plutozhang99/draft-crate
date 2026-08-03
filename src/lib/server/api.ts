import "server-only";

import { NextResponse } from "next/server";

import type { ApiFailure, ApiSuccess } from "../contracts";
import { CodexError, isCodexError } from "../codex/errors";

export class ApiRouteError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: string, message: string, status = 400, details?: unknown) {
    super(message);
    this.name = "ApiRouteError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function ok<T>(data: T, init?: ResponseInit): NextResponse<ApiSuccess<T>> {
  return NextResponse.json({ ok: true, data }, init);
}

function statusForCodexError(error: CodexError): number {
  switch (error.code) {
    case "CODEX_NOT_AUTHENTICATED":
      return 401;
    case "CODEX_MODEL_UNAVAILABLE":
      return 409;
    case "CODEX_TIMEOUT":
      return 504;
    case "CODEX_INVALID_OUTPUT":
    case "CODEX_TURN_FAILED":
      return 502;
    default:
      return 503;
  }
}

export function errorResponse(error: unknown): NextResponse<ApiFailure> {
  if (error instanceof ApiRouteError) {
    return NextResponse.json(
      {
        ok: false,
        error: { code: error.code, message: error.message, details: error.details },
      },
      { status: error.status },
    );
  }

  if (isCodexError(error)) {
    return NextResponse.json(
      {
        ok: false,
        error: { code: error.code, message: error.message, details: error.details },
      },
      { status: statusForCodexError(error) },
    );
  }

  console.error("DraftCrate API error", error);
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected local server error occurred. Check the terminal for details.",
      },
    },
    { status: 500 },
  );
}
