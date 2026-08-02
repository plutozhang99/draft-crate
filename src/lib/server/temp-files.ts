import "server-only";

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { ApiRouteError } from "./api";
import { isSupportedImage, isSupportedNote } from "./upload-limits";

const MAX_IMAGES = 20;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_TOTAL_BYTES = 80 * 1024 * 1024;
const MAX_NOTE_BYTES = 100 * 1024;

export interface PreparedItemFiles {
  directory: string;
  images: Array<{ path: string; name: string; mimeType: string }>;
  note?: string;
}

async function removeOwnedTempDirectory(directory: string, prefix: string): Promise<void> {
  const tempRoot = path.resolve(os.tmpdir());
  const resolved = path.resolve(directory);
  if (resolved.startsWith(`${tempRoot}${path.sep}`) && path.basename(resolved).startsWith(prefix)) {
    await rm(resolved, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function withTemporaryWorkspace<T>(action: (directory: string) => Promise<T>): Promise<T> {
  const prefix = "box-to-list-job-";
  const directory = await mkdtemp(path.join(os.tmpdir(), prefix));
  try {
    return await action(directory);
  } finally {
    await removeOwnedTempDirectory(directory, prefix);
  }
}

function safeFileName(name: string, index: number): string {
  const base = path.basename(name).normalize("NFKC");
  const cleaned = base.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^\.+/, "");
  return cleaned || `image-${index}`;
}

export async function withPreparedItemFiles<T>(
  formData: FormData,
  action: (files: PreparedItemFiles) => Promise<T>,
): Promise<T> {
  const directory = await mkdtemp(path.join(os.tmpdir(), "box-to-list-item-"));
  try {
    const uploaded = [...formData.values()].filter((value): value is File => value instanceof File);
    const imageFiles = uploaded.filter(isSupportedImage);
    if (imageFiles.length === 0) {
      throw new ApiRouteError("IMAGES_REQUIRED", "Upload at least one supported product image.", 400);
    }
    if (imageFiles.length > MAX_IMAGES) {
      throw new ApiRouteError(
        "TOO_MANY_IMAGES",
        `Each item can contain at most ${MAX_IMAGES} images.`,
        413,
      );
    }

    let totalBytes = 0;
    const images: PreparedItemFiles["images"] = [];
    for (const [index, file] of imageFiles.entries()) {
      if (file.size > MAX_IMAGE_BYTES) {
        throw new ApiRouteError(
          "IMAGE_TOO_LARGE",
          `'${file.name}' exceeds the ${MAX_IMAGE_BYTES / 1024 / 1024} MB per-image limit.`,
          413,
        );
      }
      totalBytes += file.size;
      if (totalBytes > MAX_TOTAL_BYTES) {
        throw new ApiRouteError("UPLOAD_TOO_LARGE", "The item images exceed the 80 MB total limit.", 413);
      }

      const safeName = `${String(index + 1).padStart(2, "0")}-${safeFileName(file.name, index + 1)}`;
      const filePath = path.join(directory, safeName);
      await writeFile(filePath, Buffer.from(await file.arrayBuffer()), { mode: 0o600 });
      images.push({ path: filePath, name: file.name, mimeType: file.type || "application/octet-stream" });
    }

    const explicitNote = formData.get("note");
    let note = typeof explicitNote === "string" ? explicitNote.trim() : "";
    if (Buffer.byteLength(note, "utf8") > MAX_NOTE_BYTES) {
      throw new ApiRouteError("NOTE_TOO_LARGE", "The item note exceeds 100 KB.", 413);
    }
    if (!note) {
      const noteFile = uploaded.find(isSupportedNote);
      if (noteFile) {
        if (noteFile.size > MAX_NOTE_BYTES) {
          throw new ApiRouteError("NOTE_TOO_LARGE", "The item note exceeds 100 KB.", 413);
        }
        const notePath = path.join(directory, "item.md");
        await writeFile(notePath, Buffer.from(await noteFile.arrayBuffer()), { mode: 0o600 });
        note = (await readFile(notePath, "utf8")).trim();
      }
    }

    return await action({ directory, images, note: note || undefined });
  } finally {
    await removeOwnedTempDirectory(directory, "box-to-list-item-");
  }
}
