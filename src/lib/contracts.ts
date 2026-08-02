export const CONDITIONS = [
  "New",
  "Used - Like New",
  "Used - Good",
  "Used - Fair",
] as const;

export type Condition = (typeof CONDITIONS)[number];
export type Platform = "facebook" | "kijiji" | "xiaohongshu" | "wechat";
export type PricingGoal = "fast" | "balanced" | "maximize";
export type WechatScene = "group" | "moments";
export type Confidence = "high" | "medium" | "low";

export interface MarketplaceComparable {
  id: string;
  title: string;
  price: number;
  currency: string;
  location?: string;
  condition?: string;
  url: string;
  observedAt: string;
  source: "facebook-direct" | "search-indexed" | "manual";
}

export interface MarketResearch {
  status: "queued" | "running" | "sufficient" | "insufficient" | "failed" | "manual-confirmed";
  query: string;
  researchedAt?: string;
  usableCount: number;
  excludedCount: number;
  confidence: Confidence;
  p25?: number;
  median?: number;
  p75?: number;
  suggestedListPrice?: number;
  quickSalePrice?: number;
  risk?: "low" | "medium" | "high";
  rationale?: string;
  limitations: string[];
  comparables: MarketplaceComparable[];
}

export interface CopyVersion {
  id: string;
  createdAt: string;
  title: string;
  body: string;
  hashtags?: string[];
  category?: string;
  language: string;
  scene?: WechatScene;
  current: boolean;
}

export interface PlatformCopyState {
  status: "not-requested" | "queued" | "generating" | "ready" | "stale" | "failed";
  versions: CopyVersion[];
  error?: string;
}

export interface ListingItem {
  id: string;
  folderName: string;
  imageNames: string[];
  note?: string;
  title: string;
  brand?: string;
  model?: string;
  category?: string;
  description: string;
  identityConfidence: Confidence;
  identityConfirmed: boolean;
  suggestedPrice?: number;
  price?: number;
  priceSource: "missing" | "user" | "ai";
  priceConfirmed: boolean;
  suggestedCondition?: Condition;
  condition?: Condition;
  conditionConfirmed: boolean;
  analysisStatus: "queued" | "running" | "complete" | "failed";
  analysisError?: string;
  research: MarketResearch;
  copy: Record<Platform, PlatformCopyState>;
  excluded: boolean;
  warnings: string[];
}

export interface ProjectSettings {
  city: string;
  region: string;
  country: string;
  currency: string;
  radiusKm: number;
  pricingGoal: PricingGoal;
  platforms: Platform[];
  wechatScene: WechatScene;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiFailure {
  ok: false;
  error: { code: string; message: string; details?: unknown };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export function isBaseReady(item: ListingItem): boolean {
  return (
    item.analysisStatus === "complete" &&
    item.identityConfirmed &&
    item.priceConfirmed &&
    item.conditionConfirmed
  );
}

export function needsAttention(item: ListingItem): boolean {
  return !item.excluded && (!isBaseReady(item) || item.warnings.length > 0);
}
