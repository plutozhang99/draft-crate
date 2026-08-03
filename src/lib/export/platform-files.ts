import {
  getPlatformCopy,
  makeCsv,
  normalizeText,
  photoPath,
} from "./sanitize";
import type {
  ExportItem,
  ExportPlatform,
  GeneratedFile,
} from "./types";

export function createKijijiCsv(
  items: ExportItem[],
  currency: string,
): GeneratedFile {
  const rows: unknown[][] = [
    [
      "ITEM_ID",
      "TITLE",
      "PRICE",
      "CURRENCY",
      "CONDITION",
      "CATEGORY",
      "DESCRIPTION",
      "SOURCE_FOLDER",
      "PHOTO_FILES",
    ],
  ];

  for (const item of items) {
    const copy = getPlatformCopy(item, "kijiji");
    rows.push([
      item.id,
      copy.title,
      item.price,
      currency,
      item.condition,
      copy.category,
      copy.description,
      item.folderName,
      item.imageNames.map(photoPath).join(" | "),
    ]);
  }

  return { path: "kijiji/kijiji-listing-drafts.csv", data: makeCsv(rows) };
}

function markdownItem(
  item: ExportItem,
  platform: ExportPlatform,
  currency: string,
): string {
  const copy = getPlatformCopy(item, platform);
  const photos = item.imageNames.map(photoPath).filter(Boolean);
  return [
    `## ${copy.title}`,
    "",
    `- 商品 ID：${normalizeText(item.id)}`,
    `- 价格：${item.price} ${currency}`,
    `- 成色：${normalizeText(item.condition)}`,
    copy.category ? `- 分类：${copy.category}` : "",
    item.folderName ? `- 来源文件夹：${normalizeText(item.folderName)}` : "",
    photos.length ? `- 图片顺序：${photos.join("、")}` : "- 图片顺序：未提供",
    "",
    copy.description || "（无描述）",
    copy.hashtags.length ? `\n${copy.hashtags.join(" ")}` : "",
    "",
    "---",
    "",
  ]
    .filter((line, index, lines) => line !== "" || lines[index - 1] !== "")
    .join("\n");
}

export function createMarkdownFile(
  items: ExportItem[],
  platform: "xiaohongshu" | "wechat",
  currency: string,
): GeneratedFile {
  const platformName = platform === "xiaohongshu" ? "小红书" : "微信";
  const intro = [
    `# DraftCrate ${platformName}发布草稿`,
    "",
    "> 这些内容是发布草稿，不会自动发布。发布前请再次核对价格、成色和平台规则。",
    "",
  ].join("\n");

  return {
    path: `${platform}/${platform}-listing-drafts.md`,
    data: `${intro}${items.map((item) => markdownItem(item, platform, currency)).join("\n")}`,
  };
}
