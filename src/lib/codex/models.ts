import "server-only";

import { getCodexClient } from "./client";
import { CodexError } from "./errors";
import type {
  CodexModel,
  CodexModelCatalog,
  CodexModelSelection,
  SupportedReasoningEffort,
} from "./types";

const MODEL_PAGE_SIZE = 100;
const MAX_MODEL_PAGES = 100;

interface RawModelListResult {
  data?: unknown;
  nextCursor?: unknown;
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function parseEfforts(value: unknown): SupportedReasoningEffort[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const raw = entry as Record<string, unknown>;
    const reasoningEffort = nonEmptyString(raw.reasoningEffort);
    const description = nonEmptyString(raw.description);
    return reasoningEffort && description ? [{ reasoningEffort, description }] : [];
  });
}

export function parseVisibleModels(data: unknown): CodexModel[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const raw = entry as Record<string, unknown>;
    if (raw.hidden === true) return [];
    const id = nonEmptyString(raw.id);
    const displayName = nonEmptyString(raw.displayName);
    const defaultReasoningEffort = nonEmptyString(raw.defaultReasoningEffort);
    const supportedReasoningEfforts = parseEfforts(raw.supportedReasoningEfforts);
    if (!id || !displayName || !defaultReasoningEffort) return [];
    if (!supportedReasoningEfforts.some((effort) => effort.reasoningEffort === defaultReasoningEffort)) {
      return [];
    }
    const description = nonEmptyString(raw.description);
    return [{
      id,
      displayName,
      ...(description ? { description } : {}),
      isDefault: raw.isDefault === true,
      supportedReasoningEfforts,
      defaultReasoningEffort,
    }];
  });
}

export async function listCodexModels(): Promise<CodexModelCatalog> {
  const models: CodexModel[] = [];
  const seenIds = new Set<string>();
  const seenCursors = new Set<string>();
  let cursor: string | undefined;

  for (let page = 0; page < MAX_MODEL_PAGES; page += 1) {
    const result = await getCodexClient().rpc<RawModelListResult>("model/list", {
      includeHidden: false,
      limit: MODEL_PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
    });
    for (const model of parseVisibleModels(result.data)) {
      if (!seenIds.has(model.id)) {
        seenIds.add(model.id);
        models.push(model);
      }
    }

    const nextCursor = nonEmptyString(result.nextCursor);
    if (!nextCursor) {
      cursor = undefined;
      break;
    }
    if (seenCursors.has(nextCursor)) {
      throw new CodexError("CODEX_PROTOCOL_ERROR", "Codex returned a repeated model-list cursor.");
    }
    seenCursors.add(nextCursor);
    cursor = nextCursor;
  }

  if (cursor) {
    throw new CodexError("CODEX_PROTOCOL_ERROR", "Codex model listing exceeded the pagination limit.");
  }
  if (models.length === 0) {
    throw new CodexError("CODEX_MODEL_UNAVAILABLE", "Codex did not advertise any available models.");
  }
  if (models.filter((model) => model.isDefault).length !== 1) {
    throw new CodexError(
      "CODEX_MODEL_UNAVAILABLE",
      "Codex did not advertise exactly one safe default model.",
    );
  }
  return { models };
}

export function resolveModelSelection(
  catalog: CodexModelCatalog,
  requestedModel?: string,
  requestedReasoningEffort?: string,
): CodexModelSelection {
  const defaultModel = catalog.models.find((model) => model.isDefault);
  if (!defaultModel) {
    throw new CodexError("CODEX_MODEL_UNAVAILABLE", "Codex did not advertise a safe default model.");
  }

  const requested = requestedModel
    ? catalog.models.find((model) => model.id === requestedModel)
    : undefined;
  const model = requested ?? defaultModel;
  const reasoningEffort =
    requested && requestedReasoningEffort &&
    model.supportedReasoningEfforts.some(
      (effort) => effort.reasoningEffort === requestedReasoningEffort,
    )
      ? requestedReasoningEffort
      : model.defaultReasoningEffort;

  return { model: model.id, reasoningEffort };
}

export async function validateModelSelection(
  requestedModel?: string,
  requestedReasoningEffort?: string,
): Promise<CodexModelSelection> {
  const catalog = await listCodexModels();
  return resolveModelSelection(catalog, requestedModel, requestedReasoningEffort);
}
