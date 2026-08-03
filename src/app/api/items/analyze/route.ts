import { randomUUID } from "node:crypto";

import { isGlobalCodexError } from "@/lib/codex/errors";
import { runCodexTurn } from "@/lib/codex/run";
import type { JsonObject } from "@/lib/codex/types";
import {
  CONDITIONS,
  type Condition,
  type CopyVersion,
  type ListingItem,
  type Platform,
  type PlatformCopyState,
  type PricingGoal,
  type ProjectSettings,
  type WechatScene,
} from "@/lib/contracts";
import { canonicalizeFacebookCategory } from "@/lib/export/facebook-categories";
import { ApiRouteError, errorResponse, ok } from "@/lib/server/api";
import { requireSomeAnalysisSuccess } from "@/lib/server/batch-results";
import { mapLimit } from "@/lib/server/map-limit";
import { assertLocalRequest } from "@/lib/server/request-security";
import { withPreparedItemFiles } from "@/lib/server/temp-files";
import {
  MAX_BATCH_BYTES,
  validateBatchFiles,
  validateBatchItemCount,
  validateFormFieldBytes,
} from "@/lib/server/upload-limits";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PLATFORMS: Platform[] = ["facebook", "kijiji", "xiaohongshu", "wechat"];
const PRICING_GOALS: PricingGoal[] = ["fast", "balanced", "maximize"];
const MIN_PRICE_COMPARABLES = 5;

const comparableSchema = z.object({
  id: z.string(),
  title: z.string(),
  price: z.number().nonnegative(),
  currency: z.string(),
  location: z.string().nullable(),
  condition: z.string().nullable(),
  url: z.string(),
  observedAt: z.string(),
  source: z.enum(["facebook-direct", "search-indexed", "manual"]),
});

const analysisResultSchema = z.object({
  providedPrice: z.number().nonnegative().nullable(),
  identity: z.object({
    title: z.string().min(1),
    brand: z.string().nullable(),
    model: z.string().nullable(),
    category: z.string().nullable(),
    description: z.string(),
    confidence: z.enum(["high", "medium", "low"]),
    suggestedCondition: z.enum(CONDITIONS),
    conditionEvidence: z.string(),
  }),
  research: z.object({
    query: z.string(),
    usableCount: z.number().int().nonnegative(),
    excludedCount: z.number().int().nonnegative(),
    confidence: z.enum(["high", "medium", "low"]),
    p25: z.number().nonnegative().nullable(),
    median: z.number().nonnegative().nullable(),
    p75: z.number().nonnegative().nullable(),
    suggestedListPrice: z.number().nonnegative().nullable(),
    quickSalePrice: z.number().nonnegative().nullable(),
    risk: z.enum(["low", "medium", "high"]),
    rationale: z.string(),
    limitations: z.array(z.string()),
    comparables: z.array(comparableSchema),
  }),
  copies: z.array(
    z.object({
      platform: z.enum(PLATFORMS),
      title: z.string(),
      body: z.string(),
      hashtags: z.array(z.string()),
      category: z.string().nullable(),
      language: z.string(),
      scene: z.enum(["group", "moments"]).nullable(),
    }),
  ),
  questions: z.array(z.string()),
  warnings: z.array(z.string()),
});

type AnalysisResult = z.infer<typeof analysisResultSchema>;

const OUTPUT_SCHEMA: JsonObject = {
  type: "object",
  additionalProperties: false,
  required: ["providedPrice", "identity", "research", "copies", "questions", "warnings"],
  properties: {
    providedPrice: { type: ["number", "null"], minimum: 0 },
    identity: {
      type: "object",
      additionalProperties: false,
      required: [
        "title",
        "brand",
        "model",
        "category",
        "description",
        "confidence",
        "suggestedCondition",
        "conditionEvidence",
      ],
      properties: {
        title: { type: "string" },
        brand: { type: ["string", "null"] },
        model: { type: ["string", "null"] },
        category: { type: ["string", "null"] },
        description: { type: "string" },
        confidence: { type: "string", enum: ["high", "medium", "low"] },
        suggestedCondition: { type: "string", enum: CONDITIONS },
        conditionEvidence: { type: "string" },
      },
    },
    research: {
      type: "object",
      additionalProperties: false,
      required: [
        "query",
        "usableCount",
        "excludedCount",
        "confidence",
        "p25",
        "median",
        "p75",
        "suggestedListPrice",
        "quickSalePrice",
        "risk",
        "rationale",
        "limitations",
        "comparables",
      ],
      properties: {
        query: { type: "string" },
        usableCount: { type: "integer", minimum: 0 },
        excludedCount: { type: "integer", minimum: 0 },
        confidence: { type: "string", enum: ["high", "medium", "low"] },
        p25: { type: ["number", "null"], minimum: 0 },
        median: { type: ["number", "null"], minimum: 0 },
        p75: { type: ["number", "null"], minimum: 0 },
        suggestedListPrice: { type: ["number", "null"], minimum: 0 },
        quickSalePrice: { type: ["number", "null"], minimum: 0 },
        risk: { type: "string", enum: ["low", "medium", "high"] },
        rationale: { type: "string" },
        limitations: { type: "array", items: { type: "string" } },
        comparables: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: [
              "id",
              "title",
              "price",
              "currency",
              "location",
              "condition",
              "url",
              "observedAt",
              "source",
            ],
            properties: {
              id: { type: "string" },
              title: { type: "string" },
              price: { type: "number", minimum: 0 },
              currency: { type: "string" },
              location: { type: ["string", "null"] },
              condition: { type: ["string", "null"] },
              url: { type: "string" },
              observedAt: { type: "string" },
              source: {
                type: "string",
                enum: ["facebook-direct", "search-indexed", "manual"],
              },
            },
          },
        },
      },
    },
    copies: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["platform", "title", "body", "hashtags", "category", "language", "scene"],
        properties: {
          platform: { type: "string", enum: PLATFORMS },
          title: { type: "string" },
          body: { type: "string" },
          hashtags: { type: "array", items: { type: "string" } },
          category: { type: ["string", "null"] },
          language: { type: "string" },
          scene: { type: ["string", "null"], enum: ["group", "moments", null] },
        },
      },
    },
    questions: { type: "array", items: { type: "string" } },
    warnings: { type: "array", items: { type: "string" } },
  },
};

function parsePlatforms(value: FormDataEntryValue | null): Platform[] {
  if (typeof value !== "string" || !value.trim()) return [...PLATFORMS];
  let raw: unknown;
  try {
    raw = value.trim().startsWith("[") ? JSON.parse(value) : value.split(",");
  } catch {
    throw new ApiRouteError("INVALID_PLATFORMS", "platforms must be a JSON array or comma-separated list.");
  }
  if (!Array.isArray(raw)) throw new ApiRouteError("INVALID_PLATFORMS", "platforms must be an array.");
  const selected = [...new Set(raw.map(String))].filter((entry): entry is Platform =>
    PLATFORMS.includes(entry as Platform),
  );
  if (selected.length === 0) throw new ApiRouteError("PLATFORMS_REQUIRED", "Select at least one platform.");
  return selected;
}

function optionalPrice(value: FormDataEntryValue | null): number | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  const price = Number(value);
  if (!Number.isFinite(price) || price < 0) {
    throw new ApiRouteError("INVALID_PRICE", "price must be a non-negative number.");
  }
  return price;
}

function boundedRadiusKm(value: FormDataEntryValue | null, fallback: unknown): number {
  const candidate =
    typeof value === "string" && value.trim() ? Number(value) : Number(fallback);
  const radius = Number.isFinite(candidate) ? candidate : 25;
  return Math.min(250, Math.max(1, radius));
}

function textField(formData: FormData, name: string, fallback = ""): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : fallback;
}

function parseSettings(formData: FormData): Partial<ProjectSettings> {
  const value = formData.get("settings");
  if (typeof value !== "string" || !value.trim()) return {};
  try {
    const parsed = JSON.parse(value) as Partial<ProjectSettings>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    throw new ApiRouteError("INVALID_SETTINGS", "settings must contain valid JSON.");
  }
}

function uploadedFiles(formData: FormData): File[] {
  return [...formData.values()].filter((value): value is File => value instanceof File);
}

function groupUploadedFiles(files: File[]): Array<{ folderName: string; files: File[] }> {
  const groups = new Map<string, File[]>();
  for (const file of files) {
    const segments = file.name.split(/[\\/]+/).filter(Boolean);
    const folderName =
      segments.length >= 3 ? segments[1] : segments.length === 2 ? segments[0] : "selected-item";
    const current = groups.get(folderName) ?? [];
    current.push(file);
    groups.set(folderName, current);
  }
  return [...groups].map(([folderName, groupFiles]) => ({ folderName, files: groupFiles }));
}

function pricingGoal(value: string): PricingGoal {
  return PRICING_GOALS.includes(value as PricingGoal) ? (value as PricingGoal) : "balanced";
}

function wechatScene(value: string): WechatScene {
  return value === "moments" ? "moments" : "group";
}

function emptyCopyState(): Record<Platform, PlatformCopyState> {
  return {
    facebook: { status: "not-requested", versions: [] },
    kijiji: { status: "not-requested", versions: [] },
    xiaohongshu: { status: "not-requested", versions: [] },
    wechat: { status: "not-requested", versions: [] },
  };
}

async function canonicalizeFacebookCopies(result: AnalysisResult): Promise<void> {
  for (const platformCopy of result.copies) {
    if (platformCopy.platform !== "facebook") continue;
    const rawCategory = platformCopy.category ?? result.identity.category;
    const canonicalCategory = await canonicalizeFacebookCategory(
      rawCategory,
      platformCopy.title || result.identity.title,
    );
    if (!canonicalCategory) continue;
    if (platformCopy.category?.trim() !== canonicalCategory) {
      result.warnings.push(
        `Facebook category normalized from "${rawCategory ?? "(missing)"}" to the template path "${canonicalCategory}".`,
      );
    }
    platformCopy.category = canonicalCategory;
  }
}

function toListingItem(
  result: AnalysisResult,
  context: {
    id: string;
    folderName: string;
    imageNames: string[];
    note?: string;
    price?: number;
    selectedPlatforms: Platform[];
  },
): ListingItem {
  const now = new Date().toISOString();
  const copy = emptyCopyState();
  for (const platformCopy of result.copies) {
    if (!context.selectedPlatforms.includes(platformCopy.platform)) continue;
    const version: CopyVersion = {
      id: randomUUID(),
      createdAt: now,
      title: platformCopy.title,
      body: platformCopy.body,
      hashtags: platformCopy.hashtags,
      category: platformCopy.category ?? undefined,
      language: platformCopy.language,
      scene: platformCopy.platform === "wechat" ? platformCopy.scene ?? undefined : undefined,
      current: true,
    };
    copy[platformCopy.platform] = { status: "ready", versions: [version] };
  }
  for (const platform of context.selectedPlatforms) {
    if (copy[platform].status === "not-requested") {
      copy[platform] = {
        status: "failed",
        versions: [],
        error: "Codex did not return copy for this requested platform.",
      };
    }
  }

  const research = result.research;
  const providedPrice = context.price ?? result.providedPrice ?? undefined;
  const limitations = [...research.limitations];
  const warnings = [
    ...result.warnings,
    ...result.questions.map((question) => `Needs confirmation: ${question}`),
  ];
  if (research.usableCount < MIN_PRICE_COMPARABLES) {
    warnings.push(
      "Price research has fewer than five usable Facebook or indexed comparables; manual price confirmation is allowed and recommended.",
    );
  }
  warnings.push(`Condition evidence: ${result.identity.conditionEvidence}`);

  return {
    id: context.id,
    folderName: context.folderName,
    imageNames: context.imageNames,
    note: context.note,
    title: result.identity.title,
    brand: result.identity.brand ?? undefined,
    model: result.identity.model ?? undefined,
    category: result.identity.category ?? undefined,
    description: result.identity.description,
    identityConfidence: result.identity.confidence,
    identityConfirmed: false,
    suggestedPrice: research.suggestedListPrice ?? undefined,
    price: providedPrice,
    priceSource: providedPrice === undefined ? "missing" : "user",
    priceConfirmed: false,
    suggestedCondition: result.identity.suggestedCondition as Condition,
    condition: undefined,
    conditionConfirmed: false,
    analysisStatus: "complete",
    research: {
      status: research.usableCount >= MIN_PRICE_COMPARABLES ? "sufficient" : "insufficient",
      query: research.query,
      researchedAt: now,
      usableCount: research.usableCount,
      excludedCount: research.excludedCount,
      confidence: research.confidence,
      p25: research.p25 ?? undefined,
      median: research.median ?? undefined,
      p75: research.p75 ?? undefined,
      suggestedListPrice: research.suggestedListPrice ?? undefined,
      quickSalePrice: research.quickSalePrice ?? undefined,
      risk: research.risk,
      rationale: research.rationale,
      limitations,
      comparables: research.comparables.map((comparable) => ({
        ...comparable,
        location: comparable.location ?? undefined,
        condition: comparable.condition ?? undefined,
      })),
    },
    copy,
    excluded: false,
    warnings: [...new Set(warnings)],
  };
}

function failedListingItem(
  folderName: string,
  files: File[],
  message: string,
): ListingItem {
  return {
    id: randomUUID(),
    folderName,
    imageNames: files.map((file) => file.name.split(/[\\/]+/).pop() ?? file.name),
    title: folderName,
    description: "",
    identityConfidence: "low",
    identityConfirmed: false,
    priceSource: "missing",
    priceConfirmed: false,
    conditionConfirmed: false,
    analysisStatus: "failed",
    analysisError: message,
    research: {
      status: "failed",
      query: folderName,
      usableCount: 0,
      excludedCount: 0,
      confidence: "low",
      limitations: [message],
      comparables: [],
    },
    copy: emptyCopyState(),
    excluded: false,
    warnings: [],
  };
}

interface UploadedFileGroup {
  folderName: string;
  files: File[];
}

interface AnalyzeGroupContext {
  singleItem: boolean;
  singleItemId?: string;
  singleFolderName?: string;
  singleNote?: string;
  selectedPlatforms: Platform[];
  userPrice?: number;
  currency: string;
  goal: PricingGoal;
  city: string;
  region: string;
  country: string;
  radiusKm: number;
  scene: WechatScene;
  model?: string;
  reasoningEffort?: string;
}

async function analyzeUploadedGroup(
  group: UploadedFileGroup,
  context: AnalyzeGroupContext,
): Promise<ListingItem> {
  const groupFormData = new FormData();
  for (const file of group.files) groupFormData.append("files", file, file.name);
  if (context.singleItem && context.singleNote !== undefined) {
    groupFormData.set("note", context.singleNote);
  }
  const id = context.singleItem ? context.singleItemId || randomUUID() : randomUUID();
  const folderName = context.singleItem
    ? context.singleFolderName || group.folderName
    : group.folderName;

  try {
    return await withPreparedItemFiles(groupFormData, async (files) => {
      const requestContext = {
        location: {
          city: context.city,
          region: context.region,
          country: context.country,
          radiusKm: context.radiusKm,
        },
        currency: context.currency,
        pricingGoal: context.goal,
        userPrice: context.userPrice ?? null,
        requestedPlatforms: context.selectedPlatforms,
        wechatScene: context.scene,
        folderName,
        note: files.note ?? null,
      };
      const prompt = `Analyze this resale item from its supplied photos and optional note.

Requirements:
1. Identify only what the evidence supports. Never invent a brand, model, specification, included accessory, working condition, or defect.
2. Suggested condition must be one of: ${CONDITIONS.join(", ")}. It is only a suggestion because photos cannot verify function or hidden damage.
3. Perform current Facebook Marketplace-oriented price research for the stated location. Use real accessible URLs only. If Facebook listings cannot be verified, use relevant indexed search evidence, label the source correctly, lower confidence, and explain the limitation. Do not fabricate comparables. Treat fewer than ${MIN_PRICE_COMPARABLES} usable Facebook-direct or search-indexed comparables as insufficient evidence and make clear that the user may confirm a price manually.
4. Determine providedPrice only when requestContext.userPrice or the natural-language note explicitly states an asking/selling price in the configured currency. Do not treat model numbers, dimensions, quantities, years, purchase prices, or ambiguous numbers as a provided price. If an explicit price exists, return it as providedPrice and assess sellability risk at that exact price. Otherwise return providedPrice as null and provide suggested list and quick-sale prices based on evidence and the pricing goal.
5. Generate exactly one best, platform-native copy for every requested platform. Adapt language, title, structure, length, hashtags, and tone to Facebook, Kijiji, 小红书, or 微信; do not merely translate. Do not claim that the item has been posted.
6. Return only the JSON object defined by the output schema.

Request context:
${JSON.stringify(requestContext, null, 2)}`;

      const raw = await runCodexTurn<unknown>({
        cwd: files.directory,
        input: [
          { type: "text", text: prompt, text_elements: [] },
          ...files.images.map((image) => ({
            type: "localImage" as const,
            path: image.path,
          })),
        ],
        outputSchema: OUTPUT_SCHEMA,
        model: context.model,
        reasoningEffort: context.reasoningEffort,
      });
      const parsed = analysisResultSchema.safeParse(raw);
      if (!parsed.success) {
        throw new ApiRouteError(
          "INVALID_AI_RESULT",
          "Codex returned data that did not match the item contract.",
          502,
          parsed.error.flatten(),
        );
      }
      await canonicalizeFacebookCopies(parsed.data);
      return toListingItem(parsed.data, {
        id,
        folderName,
        imageNames: files.images.map((image) => image.name),
        note: files.note,
        price: context.userPrice,
        selectedPlatforms: context.selectedPlatforms,
      });
    });
  } catch (error) {
    if (isGlobalCodexError(error)) throw error;
    const message = error instanceof Error ? error.message : "Item analysis failed.";
    return failedListingItem(folderName, group.files, message);
  }
}

export async function POST(request: Request) {
  try {
    assertLocalRequest(request);
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("multipart/form-data")) {
      throw new ApiRouteError("MULTIPART_REQUIRED", "Send item images as multipart/form-data.", 415);
    }
    const contentLength = Number(request.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_BATCH_BYTES + 10 * 1024 * 1024) {
      throw new ApiRouteError("BATCH_TOO_LARGE", "The request exceeds the 1 GB batch limit.", 413);
    }
    const formData = await request.formData();
    validateFormFieldBytes(formData);
    const batch = validateBatchFiles(uploadedFiles(formData));
    const groups = groupUploadedFiles(batch.acceptedFiles);
    validateBatchItemCount(groups.length);
    const settings = parseSettings(formData);
    const settingsPlatforms = settings.platforms?.length
      ? JSON.stringify(settings.platforms)
      : null;
    const selectedPlatforms = parsePlatforms(formData.get("platforms") ?? settingsPlatforms);
    const userPrice = optionalPrice(formData.get("price"));
    const currency = textField(formData, "currency", settings.currency ?? "CAD").toUpperCase().slice(0, 8);
    const goal = pricingGoal(textField(formData, "pricingGoal", settings.pricingGoal ?? "balanced"));
    const city = textField(formData, "city", settings.city ?? "Toronto");
    const region = textField(formData, "region", settings.region ?? "Ontario");
    const country = textField(formData, "country", settings.country ?? "Canada");
    const radiusKm = boundedRadiusKm(formData.get("radiusKm"), settings.radiusKm);
    const scene = wechatScene(textField(formData, "wechatScene", settings.wechatScene ?? "group"));
    const model = textField(formData, "model") || undefined;
    const reasoningEffort = textField(formData, "reasoningEffort") || undefined;
    if (groups.length === 0) {
      throw new ApiRouteError("FILES_REQUIRED", "Select a folder containing item subfolders.");
    }

    const note = formData.get("note");
    const items = await mapLimit(
      groups,
      process.env.DRAFTCRATE_ITEM_CONCURRENCY ??
        // Deprecated compatibility fallback for existing concurrency configuration.
        process.env.BOX_TO_LIST_ITEM_CONCURRENCY,
      (group) =>
        analyzeUploadedGroup(group, {
          singleItem: groups.length === 1,
          singleItemId: textField(formData, "itemId") || undefined,
          singleFolderName:
            textField(formData, "folderName") || textField(formData, "itemName") || undefined,
          singleNote: typeof note === "string" ? note : undefined,
          selectedPlatforms,
          userPrice,
          currency,
          goal,
          city,
          region,
          country,
          radiusKm,
          scene,
          model,
          reasoningEffort,
        }),
    );

    const summary = requireSomeAnalysisSuccess(items, batch.ignoredFiles);
    return ok({ items, summary, ignoredFiles: batch.ignoredFiles });
  } catch (error) {
    return errorResponse(error);
  }
}
