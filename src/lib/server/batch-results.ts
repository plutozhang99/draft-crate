import type { ListingItem } from "../contracts";
import { ApiRouteError } from "./api";

export interface AnalysisBatchSummary {
  total: number;
  succeeded: number;
  failed: number;
}

export function summarizeAnalysis(items: ListingItem[]): AnalysisBatchSummary {
  const succeeded = items.filter((item) => item.analysisStatus === "complete").length;
  const failed = items.filter((item) => item.analysisStatus === "failed").length;
  return { total: items.length, succeeded, failed };
}

export function requireSomeAnalysisSuccess(
  items: ListingItem[],
  ignoredFiles: string[],
): AnalysisBatchSummary {
  const summary = summarizeAnalysis(items);
  if (summary.succeeded === 0) {
    throw new ApiRouteError(
      "ALL_ITEMS_FAILED",
      "No item could be analyzed. Review the per-item errors and try again.",
      502,
      { items, summary, ignoredFiles },
    );
  }
  return summary;
}
