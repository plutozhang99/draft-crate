import type { ListingItem, Platform } from "../contracts";

export const EXPORT_PLATFORMS = [
  "facebook",
  "kijiji",
  "xiaohongshu",
  "wechat",
] as const satisfies readonly Platform[];

export const FACEBOOK_CONDITIONS = [
  "New",
  "Used - Like New",
  "Used - Good",
  "Used - Fair",
] as const;

export type ExportItem = ListingItem;
export type ExportPlatform = Platform;

export interface ExportRequest {
  items: ListingItem[];
  platforms: Platform[];
  batchName?: string;
  currency?: string;
}

export interface GeneratedFile {
  path: string;
  data: Buffer | string;
}

export interface ExportIssue {
  itemId?: string;
  field?: string;
  message: string;
}

export class ExportValidationError extends Error {
  readonly issues: ExportIssue[];

  constructor(message: string, issues: ExportIssue[]) {
    super(message);
    this.name = "ExportValidationError";
    this.issues = issues;
  }
}
