import { describe, expect, it } from "vitest";
import { parseVisibleModels, resolveModelSelection } from "./models";
import type { CodexModelCatalog } from "./types";

const catalog: CodexModelCatalog = {
  models: [
    {
      id: "default-model",
      displayName: "Default",
      isDefault: true,
      supportedReasoningEfforts: [
        { reasoningEffort: "low", description: "Fast" },
        { reasoningEffort: "high", description: "Deep" },
      ],
      defaultReasoningEffort: "low",
    },
    {
      id: "other-model",
      displayName: "Other",
      isDefault: false,
      supportedReasoningEfforts: [
        { reasoningEffort: "medium", description: "Balanced" },
      ],
      defaultReasoningEffort: "medium",
    },
  ],
};

describe("Codex model catalog", () => {
  it("returns only complete, visible picker metadata", () => {
    expect(parseVisibleModels([
      {
        id: "default-model",
        displayName: "Default",
        description: "The default model",
        hidden: false,
        isDefault: true,
        supportedReasoningEfforts: [
          { reasoningEffort: "low", description: "Fast" },
        ],
        defaultReasoningEffort: "low",
        secretInternalField: "not exposed",
      },
      {
        id: "hidden-model",
        displayName: "Hidden",
        hidden: true,
        supportedReasoningEfforts: [],
        defaultReasoningEffort: "low",
      },
    ])).toEqual([{
      id: "default-model",
      displayName: "Default",
      description: "The default model",
      isDefault: true,
      supportedReasoningEfforts: [
        { reasoningEffort: "low", description: "Fast" },
      ],
      defaultReasoningEffort: "low",
    }]);
  });

  it("keeps a valid requested model and effort", () => {
    expect(resolveModelSelection(catalog, "default-model", "high")).toEqual({
      model: "default-model",
      reasoningEffort: "high",
    });
  });

  it("uses the selected model's advertised effort default for a stale effort", () => {
    expect(resolveModelSelection(catalog, "other-model", "high")).toEqual({
      model: "other-model",
      reasoningEffort: "medium",
    });
  });

  it("falls back both stale values to the advertised defaults", () => {
    expect(resolveModelSelection(catalog, "removed-model", "high")).toEqual({
      model: "default-model",
      reasoningEffort: "low",
    });
  });
});
