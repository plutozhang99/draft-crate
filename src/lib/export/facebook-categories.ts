import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import ExcelJS from "exceljs";

const TEMPLATE_PATH = path.join(
  process.cwd(),
  "public",
  "templates",
  "Marketplace_Bulk_Upload_Template.xlsx",
);
const VALIDATION_SHEET = "VALIDATION";
const CATEGORY_ROW = 5;
const TOKEN_PATTERN = /[\p{L}\p{N}]+/gu;
const TOKEN_STOP_WORDS = new Set(["a", "an", "and", "for", "of", "the"]);
const GENERIC_CATEGORY_TOKENS = new Set([
  "accessory",
  "electronic",
  "furniture",
  "goods",
  "home",
  "kitchen",
]);

let categoryPromise: Promise<ReadonlySet<string>> | undefined;

function normalizedTokens(value: string): string[] {
  const raw = value.normalize("NFKC").toLocaleLowerCase("en-CA").match(TOKEN_PATTERN) || [];
  return [
    ...new Set(
      raw
        .map((token) =>
          token.length > 3 && token.endsWith("s") ? token.slice(0, -1) : token,
        )
        .filter((token) => !TOKEN_STOP_WORDS.has(token)),
    ),
  ];
}

function segments(value: string): string[] {
  return value
    .split(/\s*(?:\/{2,}|>|›|→)\s*/u)
    .map((segment) => segment.trim())
    .filter(Boolean);
}

function intersectionSize(left: string[], right: string[]): number {
  const rightSet = new Set(right);
  return left.filter((token) => rightSet.has(token)).length;
}

function isSubset(left: string[], right: string[]): boolean {
  const rightSet = new Set(right);
  return left.length > 0 && left.every((token) => rightSet.has(token));
}

async function readCategories(): Promise<ReadonlySet<string>> {
  const bytes = Uint8Array.from(await readFile(TEMPLATE_PATH));
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes.buffer);
  const sheet = workbook.getWorksheet(VALIDATION_SHEET);
  if (!sheet || (sheet.state !== "hidden" && sheet.state !== "veryHidden")) {
    throw new Error(`Facebook 模板缺少隐藏工作表：${VALIDATION_SHEET}`);
  }

  const categories = new Set<string>();
  sheet.getRow(CATEGORY_ROW).eachCell({ includeEmpty: false }, (cell) => {
    if (typeof cell.value === "string" && cell.value.trim()) {
      categories.add(cell.value.trim());
    }
  });
  if (categories.size === 0) {
    throw new Error("Facebook 模板的类别白名单为空。");
  }
  return categories;
}

export async function getFacebookCategories(): Promise<ReadonlySet<string>> {
  if (!categoryPromise) {
    categoryPromise = readCategories().catch((error) => {
      categoryPromise = undefined;
      throw error;
    });
  }
  return categoryPromise;
}

interface ScoredCategory {
  category: string;
  score: number;
  rootMatches: number;
  modifierMatches: number;
}

function scoreCandidate(
  category: string,
  rawTokens: string[],
  rawRootTokens: string[],
  titleTokens: string[],
): ScoredCategory {
  const parts = segments(category);
  const categoryTokens = normalizedTokens(category);
  const rootTokens = normalizedTokens(parts[0] || "");
  const leafTokens = normalizedTokens(parts.at(-1) || "");
  const modifierTokens = normalizedTokens(parts.slice(1, -1).join(" ")).filter(
    (token) => !GENERIC_CATEGORY_TOKENS.has(token),
  );
  const rootMatches = intersectionSize(rootTokens, rawRootTokens);
  const modifierMatches = intersectionSize(modifierTokens, [
    ...rawTokens,
    ...titleTokens,
  ]);
  return {
    category,
    rootMatches,
    modifierMatches,
    score:
      intersectionSize(categoryTokens, rawTokens) * 2 +
      rootMatches * 4 +
      intersectionSize(leafTokens, titleTokens),
  };
}

function uniqueHighConfidence(
  candidates: string[],
  rawTokens: string[],
  rawRootTokens: string[],
  titleTokens: string[],
  uniqueCandidateIsEnough: boolean,
): string | undefined {
  if (candidates.length === 1 && uniqueCandidateIsEnough) return candidates[0];

  const ranked = candidates
    .map((candidate) =>
      scoreCandidate(candidate, rawTokens, rawRootTokens, titleTokens),
    )
    .sort((left, right) => right.score - left.score);
  const best = ranked[0];
  const runnerUp = ranked[1];
  if (!best) return undefined;
  if (candidates.length === 1) {
    return best.score >= 3 ? best.category : undefined;
  }

  return best.rootMatches > 0 &&
    best.modifierMatches > 0 &&
    best.score - runnerUp.score >= 3
    ? best.category
    : undefined;
}

/**
 * Converts a likely AI taxonomy into an exact template category only when the
 * evidence yields one high-confidence winner. Ambiguous inputs return undefined.
 */
export async function canonicalizeFacebookCategory(
  raw: string | null | undefined,
  itemTitle: string,
): Promise<string | undefined> {
  const value = raw?.trim();
  if (!value) return undefined;
  const categories = await getFacebookCategories();
  if (categories.has(value)) return value;

  const rawParts = segments(value);
  const rawLeafTokens = normalizedTokens(rawParts.at(-1) || value);
  const rawRootTokens = normalizedTokens(rawParts[0] || value);
  const rawTokens = normalizedTokens(value);
  const titleTokens = normalizedTokens(itemTitle);

  const exactLeafCandidates = [...categories].filter((category) => {
    const categoryParts = segments(category);
    const leafTokens = normalizedTokens(categoryParts.at(-1) || category);
    return (
      leafTokens.length === rawLeafTokens.length &&
      isSubset(leafTokens, rawLeafTokens)
    );
  });
  const exactLeaf = uniqueHighConfidence(
    exactLeafCandidates,
    rawTokens,
    rawRootTokens,
    titleTokens,
    true,
  );
  if (exactLeaf) return exactLeaf;

  const keywordCandidates = [...categories].filter((category) => {
    const categoryParts = segments(category);
    const leafTokens = normalizedTokens(categoryParts.at(-1) || category);
    return (
      isSubset(leafTokens, rawLeafTokens) ||
      isSubset(rawLeafTokens, leafTokens)
    );
  });
  return uniqueHighConfidence(
    keywordCandidates,
    rawTokens,
    rawRootTokens,
    titleTokens,
    false,
  );
}
