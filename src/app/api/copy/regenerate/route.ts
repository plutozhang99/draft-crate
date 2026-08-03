import { randomUUID } from "node:crypto";

import { runCodexTurn } from "@/lib/codex/run";
import type { JsonObject } from "@/lib/codex/types";
import type { CopyVersion, Platform, PricingGoal, WechatScene } from "@/lib/contracts";
import { canonicalizeFacebookCategory } from "@/lib/export/facebook-categories";
import { ApiRouteError, errorResponse, ok } from "@/lib/server/api";
import { assertLocalRequest } from "@/lib/server/request-security";
import { withTemporaryWorkspace } from "@/lib/server/temp-files";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const platformSchema = z.enum(["facebook", "kijiji", "xiaohongshu", "wechat"]);
const inputSchema = z.object({
  platform: platformSchema,
  item: z.object({
    id: z.string().optional(),
    title: z.string().min(1),
    brand: z.string().optional(),
    model: z.string().optional(),
    category: z.string().optional(),
    description: z.string().default(""),
    note: z.string().optional(),
    price: z.number().nonnegative().optional(),
    suggestedPrice: z.number().nonnegative().optional(),
    condition: z.string().optional(),
    suggestedCondition: z.string().optional(),
    warnings: z.array(z.string()).default([]),
    research: z
      .object({
        confidence: z.string().optional(),
        median: z.number().optional(),
        suggestedListPrice: z.number().optional(),
        quickSalePrice: z.number().optional(),
        risk: z.string().optional(),
        rationale: z.string().optional(),
        limitations: z.array(z.string()).optional(),
      })
      .optional(),
  }),
  pricingGoal: z.enum(["fast", "balanced", "maximize"]).default("balanced"),
  scene: z.enum(["group", "moments"]).optional(),
  wechatScene: z.enum(["group", "moments"]).default("group"),
  previousCopy: z
    .object({ title: z.string(), body: z.string(), hashtags: z.array(z.string()).optional() })
    .optional(),
  guidance: z.string().max(2_000).optional(),
  model: z.string().trim().min(1).optional(),
  reasoningEffort: z.string().trim().min(1).optional(),
});

const generatedCopySchema = z.object({
  title: z.string(),
  body: z.string(),
  hashtags: z.array(z.string()),
  category: z.string().nullable(),
  language: z.string(),
  scene: z.enum(["group", "moments"]).nullable(),
});

const OUTPUT_SCHEMA: JsonObject = {
  type: "object",
  additionalProperties: false,
  required: ["title", "body", "hashtags", "category", "language", "scene"],
  properties: {
    title: { type: "string" },
    body: { type: "string" },
    hashtags: { type: "array", items: { type: "string" } },
    category: { type: ["string", "null"] },
    language: { type: "string" },
    scene: { type: ["string", "null"], enum: ["group", "moments", null] },
  },
};

function platformGuidance(platform: Platform, scene: WechatScene): string {
  switch (platform) {
    case "facebook":
      return "Optimize for Facebook Marketplace search and skimming: precise title, concrete condition/pickup facts, natural keywords, no hashtag stuffing.";
    case "kijiji":
      return "Optimize for Kijiji: searchable concise title, practical details, pickup/location clarity, and straightforward Canadian classifieds tone.";
    case "xiaohongshu":
      return "Write native 小红书-style Chinese copy with an authentic personal resale tone, scannable structure, useful hashtags, and no exaggerated influencer claims.";
    case "wechat":
      return `Write natural Chinese copy for a WeChat ${scene === "moments" ? "朋友圈" : "群聊"}; keep it socially appropriate, compact, and easy to forward.`;
  }
}

function toVersion(
  generated: z.infer<typeof generatedCopySchema>,
  platform: Platform,
): CopyVersion {
  return {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    title: generated.title,
    body: generated.body,
    hashtags: generated.hashtags,
    category: generated.category ?? undefined,
    language: generated.language,
    scene: platform === "wechat" ? generated.scene ?? undefined : undefined,
    current: true,
  };
}

export async function POST(request: Request) {
  try {
    assertLocalRequest(request);
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("application/json")) {
      throw new ApiRouteError("JSON_REQUIRED", "Send copy-generation input as application/json.", 415);
    }
    const parsedInput = inputSchema.safeParse(await request.json());
    if (!parsedInput.success) {
      throw new ApiRouteError(
        "INVALID_COPY_REQUEST",
        "The copy-generation request is invalid.",
        400,
        parsedInput.error.flatten(),
      );
    }

    const { platform, item, previousCopy, guidance } = parsedInput.data;
    const pricingGoal = parsedInput.data.pricingGoal as PricingGoal;
    const scene = (parsedInput.data.scene ?? parsedInput.data.wechatScene) as WechatScene;

    const generatedVersion = await withTemporaryWorkspace(async (directory) => {
      const prompt = `Generate one new best listing-copy version for ${platform}.

${platformGuidance(platform, scene)}

Hard rules:
- Use only facts present in the item data. Never invent functionality, accessories, defects, dimensions, original price, pickup address, warranty, or availability.
- Respect warnings and research limitations.
- This is a new candidate version, not a translation. If previousCopy exists, improve or vary it meaningfully without inventing facts.
- Do not say the listing has already been posted and do not perform any external action.
- Return only the JSON object defined by the output schema.

Context:
${JSON.stringify(
  {
    platform,
    pricingGoal,
    wechatScene: scene,
    item,
    previousCopy: previousCopy ?? null,
    userGuidance: guidance?.trim() || null,
  },
  null,
  2,
)}`;

      const raw = await runCodexTurn<unknown>({
        cwd: directory,
        input: [{ type: "text", text: prompt, text_elements: [] }],
        outputSchema: OUTPUT_SCHEMA,
        model: parsedInput.data.model,
        reasoningEffort: parsedInput.data.reasoningEffort,
      });
      const parsed = generatedCopySchema.safeParse(raw);
      if (!parsed.success) {
        throw new ApiRouteError(
          "INVALID_AI_RESULT",
          "Codex returned copy that did not match the platform-copy contract.",
          502,
          parsed.error.flatten(),
        );
      }
      const generated = parsed.data;
      let categoryWarning: string | undefined;
      if (platform === "facebook") {
        const rawCategory = generated.category ?? item.category;
        const canonicalCategory = await canonicalizeFacebookCategory(
          rawCategory,
          generated.title || item.title,
        );
        if (canonicalCategory) {
          if (generated.category?.trim() !== canonicalCategory) {
            categoryWarning = `Facebook category normalized from "${rawCategory ?? "(missing)"}" to the template path "${canonicalCategory}".`;
          }
          generated.category = canonicalCategory;
        }
      }
      return {
        version: toVersion(generated, platform),
        categoryWarning,
      };
    });

    return ok({
      platform,
      version: generatedVersion.version,
      warnings: generatedVersion.categoryWarning
        ? [generatedVersion.categoryWarning]
        : [],
    });
  } catch (error) {
    return errorResponse(error);
  }
}
