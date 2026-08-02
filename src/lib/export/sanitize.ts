import type { CopyVersion, Platform } from "../contracts";
import type { ExportItem } from "./types";

const FORMULA_PREFIX = /^[\s\u0000-\u001f]*[=+\-@]/u;
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu;
const UNSAFE_FILENAME_CHARACTERS = /[<>:"/\\|?*\u0000-\u001f\u007f]/gu;

export function normalizeText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(CONTROL_CHARACTERS, "")
    .trim();
}

/**
 * Prevent spreadsheet programs from interpreting user or model text as a formula.
 * The leading apostrophe is the portable convention used by spreadsheet importers.
 */
export function escapeSpreadsheetFormula(value: unknown): string {
  const text = normalizeText(value);
  return FORMULA_PREFIX.test(text) ? `'${text}` : text;
}

export function sanitizeFileStem(value: unknown, fallback = "box-to-list"): string {
  const stem = normalizeText(value)
    .replace(UNSAFE_FILENAME_CHARACTERS, "-")
    .replace(/\.{2,}/gu, ".")
    .replace(/^\.+|\.+$/gu, "")
    .replace(/\s+/gu, "-")
    .replace(/-+/gu, "-")
    .slice(0, 80);

  return stem || fallback;
}

export function csvCell(value: unknown): string {
  const escaped = escapeSpreadsheetFormula(value).replace(/"/gu, '""');
  return `"${escaped}"`;
}

export function makeCsv(rows: unknown[][]): string {
  // A UTF-8 BOM helps desktop spreadsheet software open Chinese text correctly.
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export function getPlatformVersion(
  item: ExportItem,
  platform: Platform,
): CopyVersion | undefined {
  const versions = item.copy?.[platform]?.versions || [];
  return versions.find((version) => version.current) || versions.at(-1);
}

export function getPlatformCopy(
  item: ExportItem,
  platform: Platform,
): {
  title: string;
  description: string;
  category: string;
  hashtags: string[];
} {
  const copy = getPlatformVersion(item, platform);
  return {
    title: normalizeText(copy?.title || item.title),
    description: normalizeText(copy?.body || item.description),
    category: normalizeText(copy?.category || item.category),
    hashtags: (copy?.hashtags || []).map(normalizeText).filter(Boolean),
  };
}

export function photoPath(photo: string): string {
  return normalizeText(photo);
}
