import {
  EXPORT_PLATFORMS,
  FACEBOOK_CONDITIONS,
  ExportValidationError,
  type ExportIssue,
  type ExportItem,
  type ExportPlatform,
  type ExportRequest,
} from "./types";
import { getPlatformVersion, normalizeText } from "./sanitize";

const MAX_EXPORT_ITEMS = 500;

function validateItem(
  item: ExportItem,
  platforms: ExportPlatform[],
): ExportIssue[] {
  const issues: ExportIssue[] = [];
  const add = (field: string, message: string) =>
    issues.push({ itemId: item.id || undefined, field, message });

  if (!normalizeText(item.id)) add("id", "商品缺少稳定 ID。");
  if (item.excluded) add("excluded", "已排除的商品不能包含在导出请求中。");
  if (!item.identityConfirmed) add("identityConfirmed", "商品身份尚未确认。");
  if (!item.priceConfirmed) add("priceConfirmed", "商品价格尚未确认。");
  if (!item.conditionConfirmed) add("conditionConfirmed", "商品成色尚未确认。");
  if (!normalizeText(item.title)) add("title", "标题不能为空。");
  if (typeof item.price !== "number" || !Number.isFinite(item.price) || item.price < 0) {
    add("price", "价格必须是大于或等于 0 的有限数字。");
  }
  if (!normalizeText(item.condition)) add("condition", "成色不能为空。");

  for (const platform of platforms) {
    if (!getPlatformVersion(item, platform)) {
      add(
        `copy.${platform}`,
        `缺少 ${platform} 平台文案；不能用通用商品字段冒充平台优化文案。`,
      );
    }
  }

  if (platforms.includes("facebook")) {
    const facebookCopy = getPlatformVersion(item, "facebook");
    if (facebookCopy && !normalizeText(facebookCopy.title)) {
      add("copy.facebook.title", "Facebook 文案标题不能为空。");
    }
    if (facebookCopy && normalizeText(facebookCopy.title).length > 150) {
      add("copy.facebook.title", "Facebook 文案标题不能超过 150 个字符。");
    }
    if (facebookCopy && normalizeText(facebookCopy.body).length > 5_000) {
      add("copy.facebook.description", "Facebook 文案描述不能超过 5,000 个字符。");
    }
    if (facebookCopy && !facebookCopy.category?.trim()) {
      add(
        "copy.facebook.category",
        "Facebook 文案必须包含模板白名单中的精确类目路径。",
      );
    }
    if (!FACEBOOK_CONDITIONS.includes(item.condition as never)) {
      add(
        "condition",
        `Facebook 成色必须是：${FACEBOOK_CONDITIONS.join("、")}。`,
      );
    }
    if (!Number.isInteger(item.price)) {
      add("price", "Facebook 模板要求整数价格。");
    }
  }

  return issues;
}

export function validateExportRequest(input: ExportRequest): ExportRequest {
  const issues: ExportIssue[] = [];
  if (!input || typeof input !== "object") {
    throw new ExportValidationError("导出请求无效。", [
      { message: "请求体必须是 JSON 对象。" },
    ]);
  }

  if (!Array.isArray(input.items) || input.items.length === 0) {
    issues.push({ field: "items", message: "至少需要一件商品。" });
  } else if (input.items.length > MAX_EXPORT_ITEMS) {
    issues.push({
      field: "items",
      message: `单次最多导出 ${MAX_EXPORT_ITEMS} 件商品。`,
    });
  }

  if (!Array.isArray(input.platforms) || input.platforms.length === 0) {
    issues.push({ field: "platforms", message: "至少选择一个导出平台。" });
  }

  const requestedPlatforms = Array.isArray(input.platforms)
    ? input.platforms
    : [];
  const invalidPlatforms = requestedPlatforms.filter(
    (platform) => !EXPORT_PLATFORMS.includes(platform),
  );
  if (invalidPlatforms.length > 0) {
    issues.push({
      field: "platforms",
      message: `不支持的平台：${invalidPlatforms.join("、")}。`,
    });
  }

  const platforms = [...new Set(requestedPlatforms)] as ExportPlatform[];
  const currency = normalizeText(input.currency || "USD").toUpperCase();
  const seenIds = new Set<string>();
  const requestedItems = Array.isArray(input.items) ? input.items : [];
  for (const item of requestedItems) {
    issues.push(...validateItem(item, platforms));
    const id = normalizeText(item.id);
    if (id && seenIds.has(id)) {
      issues.push({ itemId: id, field: "id", message: "商品 ID 重复。" });
    }
    seenIds.add(id);
  }

  if (issues.length > 0) {
    throw new ExportValidationError("请先处理所有导出问题。", issues);
  }

  return {
    ...input,
    items: requestedItems,
    platforms,
    currency,
    batchName: normalizeText(input.batchName || "box-to-list-export"),
  };
}
