import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ReviewBulkConfirmDropdown } from "./draftcrate-dashboard";

describe("ReviewBulkConfirmDropdown", () => {
  it("renders a single button trigger without nesting buttons", () => {
    const markup = renderToStaticMarkup(
      createElement(ReviewBulkConfirmDropdown, { onConfirm: vi.fn() }),
    );

    expect(markup.match(/<button\b/g)).toHaveLength(1);
    expect(markup).not.toMatch(/<button\b[^>]*>.*<button\b/s);
    expect(markup).toContain("按 AI 建议确认");
  });
});
