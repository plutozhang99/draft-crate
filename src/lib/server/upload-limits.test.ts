import { describe, expect, it } from "vitest";

import { ApiRouteError } from "./api";
import {
  MAX_BATCH_BYTES,
  MAX_BATCH_FILES,
  MAX_BATCH_ITEMS,
  validateBatchFiles,
  validateBatchItemCount,
  validateFormFieldBytes,
  type UploadFileLike,
} from "./upload-limits";

function file(name: string, size: number, type = "application/octet-stream"): UploadFileLike {
  return { name, size, type };
}

function errorCode(action: () => unknown): string | undefined {
  try {
    action();
  } catch (error) {
    return error instanceof ApiRouteError ? error.code : undefined;
  }
  return undefined;
}

describe("batch upload limits", () => {
  it("rejects more than 2,000 files before processing items", () => {
    const files = Array.from({ length: MAX_BATCH_FILES + 1 }, (_, index) =>
      file(`root/item/image-${index}.jpg`, 1, "image/jpeg"),
    );
    expect(errorCode(() => validateBatchFiles(files))).toBe("TOO_MANY_FILES");
  });

  it("rejects a batch larger than 1 GB without allocating file contents", () => {
    const files = [
      file("root/a/1.jpg", Math.floor(MAX_BATCH_BYTES * 0.6), "image/jpeg"),
      file("root/b/1.jpg", Math.floor(MAX_BATCH_BYTES * 0.5), "image/jpeg"),
    ];
    expect(errorCode(() => validateBatchFiles(files))).toBe("BATCH_TOO_LARGE");
  });

  it("ignores small unrelated files but rejects large unrelated files", () => {
    const result = validateBatchFiles([
      file("root/item/photo.jpg", 10, "image/jpeg"),
      file("root/.DS_Store", 100),
    ]);
    expect(result.acceptedFiles).toHaveLength(1);
    expect(result.ignoredFiles).toEqual(["root/.DS_Store"]);

    expect(
      errorCode(() => validateBatchFiles([file("root/item/archive.zip", 2 * 1024 * 1024)])),
    ).toBe("UNSUPPORTED_LARGE_FILE");
  });

  it("rejects more than 100 item folders", () => {
    expect(errorCode(() => validateBatchItemCount(MAX_BATCH_ITEMS + 1))).toBe("TOO_MANY_ITEMS");
  });

  it("bounds non-file multipart fields", () => {
    const formData = new FormData();
    formData.set("settings", "x".repeat(1024 * 1024 + 1));
    expect(errorCode(() => validateFormFieldBytes(formData))).toBe("FORM_FIELDS_TOO_LARGE");
  });
});
