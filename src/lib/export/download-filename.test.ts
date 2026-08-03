import { describe, expect, it } from "vitest";
import {
  DEFAULT_EXPORT_FILENAME,
  getExportDownloadFilename,
} from "./download-filename";

describe("getExportDownloadFilename", () => {
  it("uses the quoted batch-derived filename", () => {
    expect(
      getExportDownloadFilename(
        'attachment; filename="moving-sale.zip"',
      ),
    ).toBe("moving-sale.zip");
  });

  it("prefers and decodes a UTF-8 filename*", () => {
    expect(
      getExportDownloadFilename(
        "attachment; filename=\"draftcrate-export.zip\"; filename*=UTF-8''%E6%90%AC%E5%AE%B6%E5%87%BA%E5%94%AE.zip",
      ),
    ).toBe("搬家出售.zip");
  });

  it("falls back to filename when filename* is malformed", () => {
    expect(
      getExportDownloadFilename(
        "attachment; filename=\"moving-sale.zip\"; filename*=UTF-8''%E0%A4%A",
      ),
    ).toBe("moving-sale.zip");
  });

  it("uses the stable fallback for missing or malformed filenames", () => {
    expect(getExportDownloadFilename(null)).toBe(DEFAULT_EXPORT_FILENAME);
    expect(getExportDownloadFilename("attachment; filename=\"unterminated.zip"))
      .toBe(DEFAULT_EXPORT_FILENAME);
  });

  it("rejects path separators and control characters after decoding", () => {
    expect(
      getExportDownloadFilename("attachment; filename*=UTF-8''..%2Fsecret.zip"),
    ).toBe(DEFAULT_EXPORT_FILENAME);
    expect(
      getExportDownloadFilename('attachment; filename="bad/path.zip"'),
    ).toBe(DEFAULT_EXPORT_FILENAME);
    expect(
      getExportDownloadFilename("attachment; filename*=UTF-8''bad%5Cpath.zip"),
    ).toBe(DEFAULT_EXPORT_FILENAME);
    expect(
      getExportDownloadFilename("attachment; filename*=UTF-8''bad%0Aname.zip"),
    ).toBe(DEFAULT_EXPORT_FILENAME);
  });
});
