import ExcelJS from "exceljs";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import type { ListingItem } from "../contracts";
import { createExportBundle } from "./bundle";
import { escapeSpreadsheetFormula, sanitizeFileStem } from "./sanitize";

function listing(id: string, overrides: Partial<ListingItem> = {}): ListingItem {
  const version = (platform: string) => ({
    id: `${id}-${platform}-v1`,
    createdAt: "2026-08-02T00:00:00.000Z",
    title: `Desk lamp ${id}`,
    body: "Working lamp with a visible scratch.",
    category: "Home & Kitchen//Lamps & Lighting//Lamps",
    language: platform === "facebook" || platform === "kijiji" ? "en-CA" : "zh-CN",
    current: true,
  });

  return {
    id,
    folderName: id,
    imageNames: ["01.jpg", "02.jpg"],
    title: `Desk lamp ${id}`,
    description: "Working lamp with a visible scratch.",
    identityConfidence: "high",
    identityConfirmed: true,
    price: 20,
    priceSource: "user",
    priceConfirmed: true,
    condition: "Used - Good",
    conditionConfirmed: true,
    analysisStatus: "complete",
    research: {
      status: "insufficient",
      query: "desk lamp",
      usableCount: 0,
      excludedCount: 0,
      confidence: "low",
      limitations: ["No live test data."],
      comparables: [],
    },
    copy: {
      facebook: { status: "ready", versions: [version("facebook")] },
      kijiji: { status: "ready", versions: [version("kijiji")] },
      xiaohongshu: { status: "ready", versions: [version("xiaohongshu")] },
      wechat: { status: "ready", versions: [version("wechat")] },
    },
    excluded: false,
    warnings: [],
    ...overrides,
  };
}

describe("export validation", () => {
  it("blocks every included item until identity, price and condition are confirmed", async () => {
    const item = listing("unconfirmed", {
      identityConfirmed: false,
      priceConfirmed: false,
      conditionConfirmed: false,
    });

    await expect(
      createExportBundle({ items: [item], platforms: ["kijiji"] }),
    ).rejects.toMatchObject({
      name: "ExportValidationError",
      issues: expect.arrayContaining([
        expect.objectContaining({ field: "identityConfirmed" }),
        expect.objectContaining({ field: "priceConfirmed" }),
        expect.objectContaining({ field: "conditionConfirmed" }),
      ]),
    });
  });

  it("escapes spreadsheet formulas and sanitizes filenames", () => {
    expect(escapeSpreadsheetFormula(" =WEBSERVICE(\"bad\")")).toBe(
      "'=WEBSERVICE(\"bad\")",
    );
    expect(sanitizeFileStem("../../moving/sale"))
      .not.toMatch(/[\\/]/u);
  });

  it("uses DraftCrate names for default bundles and generated guides", async () => {
    const bundle = await createExportBundle({
      items: [listing("default-brand")],
      platforms: ["kijiji"],
    });
    const zip = await JSZip.loadAsync(bundle.data);

    expect(bundle.filename).toBe("draftcrate-export.zip");
    expect(await zip.file("UPLOAD_GUIDE.md")?.async("string")).toContain(
      "# DraftCrate 上传指南",
    );
  });

  it("requires a generated version for every selected platform", async () => {
    const item = listing("missing-copy");
    item.copy.wechat.versions = [];

    await expect(
      createExportBundle({ items: [item], platforms: ["wechat"] }),
    ).rejects.toMatchObject({
      name: "ExportValidationError",
      issues: expect.arrayContaining([
        expect.objectContaining({ field: "copy.wechat" }),
      ]),
    });
  });
});

describe("Facebook export", () => {
  it(
    "splits 51 listings into two template workbooks",
    async () => {
      const items = Array.from({ length: 51 }, (_, index) =>
        listing(`item-${index + 1}`),
      );
      items[0].copy.facebook.versions[0].title = "=DANGEROUS()";

      const bundle = await createExportBundle({
        items,
        platforms: ["facebook"],
        batchName: "facebook-test",
        currency: "USD",
      });
      const zip = await JSZip.loadAsync(bundle.data);
      const workbooks = Object.keys(zip.files).filter((name) =>
        name.endsWith(".xlsx"),
      );

      expect(workbooks).toHaveLength(2);
      expect(zip.file("manifest.csv")).not.toBeNull();
      expect(zip.file("UPLOAD_GUIDE.md")).not.toBeNull();

      const firstWorkbook = zip.file(workbooks[0]);
      expect(firstWorkbook).not.toBeNull();
      const bytes = await firstWorkbook!.async("uint8array");
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(Uint8Array.from(bytes).buffer);
      const sheet = workbook.getWorksheet("Bulk Upload Template");
      expect(workbook.getWorksheet("VALIDATION")?.state).toBe("hidden");
      expect(sheet?.getCell("C5").dataValidation.formulae).toEqual([
        "VALIDATION!$A$3:$D$3",
      ]);
      expect(sheet?.getCell("E54").dataValidation.formulae).toEqual([
        "VALIDATION!$A$5:$BSX$5",
      ]);
      expect(sheet?.getCell("C55").dataValidation).toBeUndefined();
      expect(sheet?.getCell("A5").value).toBe("'=DANGEROUS()");
      expect(sheet?.getCell("A54").value).toBe("Desk lamp item-50");
      expect(sheet?.getCell("A55").value).toBeNull();
    },
    20_000,
  );

  it("rejects a category that is not in the template whitelist", async () => {
    const item = listing("bad-category");
    item.copy.facebook.versions[0].category = "Invented//Category";

    await expect(
      createExportBundle({
        items: [item],
        platforms: ["facebook"],
        currency: "CAD",
      }),
    ).rejects.toMatchObject({
      name: "ExportValidationError",
      issues: expect.arrayContaining([
        expect.objectContaining({
          itemId: "bad-category",
          field: "copy.facebook.category",
        }),
      ]),
    });
  });
});
