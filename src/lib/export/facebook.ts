import { readFile } from "node:fs/promises";
import path from "node:path";
import ExcelJS from "exceljs";
import {
  escapeSpreadsheetFormula,
  getPlatformCopy,
  getPlatformVersion,
} from "./sanitize";
import {
  ExportValidationError,
  type ExportItem,
  type GeneratedFile,
} from "./types";
import { getFacebookCategories } from "./facebook-categories";

const FACEBOOK_TEMPLATE = path.join(
  process.cwd(),
  "public",
  "templates",
  "Marketplace_Bulk_Upload_Template.xlsx",
);
const FACEBOOK_SHEET = "Bulk Upload Template";
const FIRST_DATA_ROW = 5;
const FACEBOOK_BATCH_SIZE = 50;

type WorksheetWithDataValidationModel = ExcelJS.Worksheet & {
  dataValidations: {
    model: Record<string, ExcelJS.DataValidation | undefined>;
  };
};

async function loadTemplate(): Promise<ExcelJS.Workbook> {
  let data: Uint8Array<ArrayBuffer>;
  try {
    data = Uint8Array.from(await readFile(FACEBOOK_TEMPLATE));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(
        "缺少 Facebook 模板：public/templates/Marketplace_Bulk_Upload_Template.xlsx",
      );
    }
    throw error;
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(data.buffer);
  return workbook;
}

function assertValidCategories(
  items: ExportItem[],
  categories: ReadonlySet<string>,
): void {
  const issues = items.flatMap((item) => {
    const category = getPlatformVersion(item, "facebook")?.category?.trim();
    return category && categories.has(category)
      ? []
      : [
          {
            itemId: item.id,
            field: "copy.facebook.category",
            message: category
              ? `Facebook 类目不在模板白名单中：${category}`
              : "Facebook 文案缺少类目。",
          },
        ];
  });

  if (issues.length > 0) {
    throw new ExportValidationError(
      "Facebook 类目校验失败，未生成 XLSX。",
      issues,
    );
  }
}

function applyRow(row: ExcelJS.Row, item: ExportItem): void {
  const copy = getPlatformCopy(item, "facebook");
  row.getCell(1).value = escapeSpreadsheetFormula(copy.title);
  row.getCell(2).value = item.price ?? 0;
  row.getCell(3).value = escapeSpreadsheetFormula(item.condition);
  row.getCell(4).value = escapeSpreadsheetFormula(copy.description);
  row.getCell(5).value = escapeSpreadsheetFormula(copy.category);
  row.getCell(3).dataValidation = {
    type: "list",
    allowBlank: false,
    formulae: ["VALIDATION!$A$3:$D$3"],
  };
  row.getCell(5).dataValidation = {
    type: "list",
    allowBlank: false,
    formulae: ["VALIDATION!$A$5:$BSX$5"],
  };
  row.commit();
}

export async function createFacebookFiles(
  items: ExportItem[],
): Promise<GeneratedFile[]> {
  const files: GeneratedFile[] = [];
  const batchCount = Math.ceil(items.length / FACEBOOK_BATCH_SIZE);
  const categories = await getFacebookCategories();

  for (let batchIndex = 0; batchIndex < batchCount; batchIndex += 1) {
    const workbook = await loadTemplate();
    const worksheet = workbook.getWorksheet(FACEBOOK_SHEET);
    if (!worksheet) {
      throw new Error(`Facebook 模板缺少工作表：${FACEBOOK_SHEET}`);
    }

    // ExcelJS expands full-column validation ranges into ~2.1 million cell
    // entries. The export has at most 50 data rows, so rebuild only those cells.
    (worksheet as WorksheetWithDataValidationModel).dataValidations.model = {};

    if (worksheet.rowCount >= FIRST_DATA_ROW) {
      worksheet.spliceRows(
        FIRST_DATA_ROW,
        worksheet.rowCount - FIRST_DATA_ROW + 1,
      );
    }

    const batch = items.slice(
      batchIndex * FACEBOOK_BATCH_SIZE,
      (batchIndex + 1) * FACEBOOK_BATCH_SIZE,
    );
    assertValidCategories(batch, categories);
    batch.forEach((item, itemIndex) => {
      applyRow(worksheet.getRow(FIRST_DATA_ROW + itemIndex), item);
    });

    const data = await workbook.xlsx.writeBuffer();
    files.push({
      path: `facebook/facebook-bulk-${String(batchIndex + 1).padStart(2, "0")}-of-${String(batchCount).padStart(2, "0")}.xlsx`,
      data: Buffer.from(data),
    });
  }

  return files;
}
