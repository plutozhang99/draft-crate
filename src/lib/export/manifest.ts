import { getPlatformCopy, makeCsv, photoPath } from "./sanitize";
import type { ExportItem, ExportPlatform, GeneratedFile } from "./types";

const PLATFORM_OUTPUT: Record<ExportPlatform, string> = {
  facebook: "facebook/facebook-bulk-*.xlsx",
  kijiji: "kijiji/kijiji-listing-drafts.csv",
  xiaohongshu: "xiaohongshu/xiaohongshu-listing-drafts.md",
  wechat: "wechat/wechat-listing-drafts.md",
};

export function createManifest(
  items: ExportItem[],
  platforms: ExportPlatform[],
  currency: string,
): GeneratedFile {
  const rows: unknown[][] = [
    [
      "ITEM_ID",
      "SOURCE_FOLDER",
      "PLATFORM",
      "OUTPUT_FILE",
      "TITLE",
      "PRICE",
      "CURRENCY",
      "CONDITION",
      "PHOTO_COUNT",
      "PHOTO_FILES",
      "CONFIRMED",
    ],
  ];

  for (const item of items) {
    for (const platform of platforms) {
      const photos = item.imageNames.map(photoPath).filter(Boolean);
      rows.push([
        item.id,
        item.folderName,
        platform,
        PLATFORM_OUTPUT[platform],
        getPlatformCopy(item, platform).title,
        item.price,
        currency,
        item.condition,
        photos.length,
        photos.join(" | "),
        "yes",
      ]);
    }
  }

  return { path: "manifest.csv", data: makeCsv(rows) };
}
