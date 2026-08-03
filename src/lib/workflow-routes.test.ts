import { describe, expect, it } from "vitest";
import {
  getWorkflowGuard,
  workflowStepFromPathname,
  WORKFLOW_ROUTES,
} from "./workflow-routes";

describe("workflow routes", () => {
  it("maps every top-level URL to its workflow step", () => {
    expect(Object.entries(WORKFLOW_ROUTES).map(([step, path]) => [
      workflowStepFromPathname(path),
      step,
    ])).toEqual([
      ["connect", "connect"],
      ["import", "import"],
      ["review", "review"],
      ["copy", "copy"],
      ["export", "export"],
    ]);
  });

  it("guards review and export when a new session has no items", () => {
    expect(getWorkflowGuard("review", { itemCount: 0, readyItemCount: 0 })?.destination)
      .toBe("/init");
    expect(getWorkflowGuard("export", { itemCount: 0, readyItemCount: 0 })?.destination)
      .toBe("/init");
  });

  it("routes copy to import without items and review without ready items", () => {
    expect(getWorkflowGuard("copy", { itemCount: 0, readyItemCount: 0 })?.destination)
      .toBe("/init");
    expect(getWorkflowGuard("copy", { itemCount: 2, readyItemCount: 0 })?.destination)
      .toBe("/review");
    expect(getWorkflowGuard("copy", { itemCount: 2, readyItemCount: 1 })).toBeNull();
  });

  it("allows protected routes when their minimum state exists", () => {
    expect(getWorkflowGuard("review", { itemCount: 1, readyItemCount: 0 })).toBeNull();
    expect(getWorkflowGuard("export", { itemCount: 1, readyItemCount: 0 })).toBeNull();
  });
});
