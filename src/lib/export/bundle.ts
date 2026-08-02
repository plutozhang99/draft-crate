import JSZip from "jszip";
import { createFacebookFiles } from "./facebook";
import { createUploadGuide } from "./guide";
import { createManifest } from "./manifest";
import { createKijijiCsv, createMarkdownFile } from "./platform-files";
import { sanitizeFileStem } from "./sanitize";
import type { ExportRequest, GeneratedFile } from "./types";
import { validateExportRequest } from "./validate";

export interface ExportBundle {
  filename: string;
  data: Buffer;
  files: string[];
}

export async function createExportBundle(
  rawRequest: ExportRequest,
): Promise<ExportBundle> {
  const request = validateExportRequest(rawRequest);
  const currency = request.currency || "USD";
  const generated: GeneratedFile[] = [];

  if (request.platforms.includes("facebook")) {
    generated.push(...(await createFacebookFiles(request.items)));
  }
  if (request.platforms.includes("kijiji")) {
    generated.push(createKijijiCsv(request.items, currency));
  }
  if (request.platforms.includes("xiaohongshu")) {
    generated.push(createMarkdownFile(request.items, "xiaohongshu", currency));
  }
  if (request.platforms.includes("wechat")) {
    generated.push(createMarkdownFile(request.items, "wechat", currency));
  }

  generated.push(createManifest(request.items, request.platforms, currency));
  generated.push({
    path: "UPLOAD_GUIDE.md",
    data: createUploadGuide(request.platforms, currency),
  });

  const zip = new JSZip();
  for (const file of generated) {
    zip.file(file.path, file.data);
  }

  const data = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  const filename = `${sanitizeFileStem(request.batchName)}.zip`;
  return { filename, data, files: generated.map((file) => file.path) };
}
