import path from "node:path";

import { ApiRouteError } from "./api";

export const MAX_BATCH_ITEMS = 100;
export const MAX_BATCH_FILES = 2_000;
export const MAX_BATCH_BYTES = 1024 * 1024 * 1024;
export const MAX_IGNORED_FILE_BYTES = 1024 * 1024;
export const MAX_FORM_FIELD_BYTES = 1024 * 1024;

const IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);
const NOTE_NAMES = new Set(["item.md", "item.txt", "notes.md"]);

export interface UploadFileLike {
  name: string;
  type: string;
  size: number;
}

export interface BatchFileValidation<T extends UploadFileLike> {
  acceptedFiles: T[];
  ignoredFiles: string[];
  totalFiles: number;
  totalBytes: number;
}

export function isSupportedImage(file: UploadFileLike): boolean {
  return (
    IMAGE_MIMES.has(file.type.toLowerCase()) ||
    IMAGE_EXTENSIONS.has(path.extname(file.name).toLowerCase())
  );
}

export function isSupportedNote(file: UploadFileLike): boolean {
  return NOTE_NAMES.has(path.basename(file.name).toLowerCase());
}

export function validateBatchFiles<T extends UploadFileLike>(files: T[]): BatchFileValidation<T> {
  if (files.length > MAX_BATCH_FILES) {
    throw new ApiRouteError(
      "TOO_MANY_FILES",
      `A batch can contain at most ${MAX_BATCH_FILES} files.`,
      413,
      { totalFiles: files.length, maxFiles: MAX_BATCH_FILES },
    );
  }

  let totalBytes = 0;
  const acceptedFiles: T[] = [];
  const ignoredFiles: string[] = [];
  for (const file of files) {
    if (!Number.isSafeInteger(file.size) || file.size < 0) {
      throw new ApiRouteError("INVALID_FILE_SIZE", `'${file.name}' has an invalid size.`, 400);
    }
    totalBytes += file.size;
    if (totalBytes > MAX_BATCH_BYTES) {
      throw new ApiRouteError(
        "BATCH_TOO_LARGE",
        "The selected folder exceeds the 1 GB batch limit.",
        413,
        { totalBytes, maxBytes: MAX_BATCH_BYTES },
      );
    }

    if (isSupportedImage(file) || isSupportedNote(file)) {
      acceptedFiles.push(file);
      continue;
    }

    if (file.size > MAX_IGNORED_FILE_BYTES) {
      throw new ApiRouteError(
        "UNSUPPORTED_LARGE_FILE",
        `'${file.name}' is not a supported image or item note and exceeds the 1 MB ignored-file limit.`,
        413,
      );
    }
    ignoredFiles.push(file.name);
  }

  return { acceptedFiles, ignoredFiles, totalFiles: files.length, totalBytes };
}

export function validateBatchItemCount(itemCount: number): void {
  if (itemCount > MAX_BATCH_ITEMS) {
    throw new ApiRouteError(
      "TOO_MANY_ITEMS",
      `A batch can contain at most ${MAX_BATCH_ITEMS} item folders.`,
      413,
      { itemCount, maxItems: MAX_BATCH_ITEMS },
    );
  }
}

export function validateFormFieldBytes(formData: FormData): void {
  let totalBytes = 0;
  for (const value of formData.values()) {
    if (typeof value !== "string") continue;
    totalBytes += Buffer.byteLength(value, "utf8");
    if (totalBytes > MAX_FORM_FIELD_BYTES) {
      throw new ApiRouteError(
        "FORM_FIELDS_TOO_LARGE",
        "The non-file form fields exceed the 1 MB batch limit.",
        413,
      );
    }
  }
}
