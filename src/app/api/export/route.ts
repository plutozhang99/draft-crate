import { createExportBundle, ExportValidationError } from "../../../lib/export";
import type { ExportRequest } from "../../../lib/export";
import { ApiRouteError, errorResponse } from "../../../lib/server/api";
import { assertLocalRequest } from "../../../lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    assertLocalRequest(request);
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("application/json")) {
      return Response.json(
        { error: "请求必须使用 application/json。" },
        { status: 415 },
      );
    }

    const payload = (await request.json()) as ExportRequest;
    const bundle = await createExportBundle(payload);

    return new Response(new Uint8Array(bundle.data), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="draftcrate-export.zip"; filename*=UTF-8''${encodeURIComponent(bundle.filename)}`,
        "Cache-Control": "no-store",
        "X-DraftCrate-Files": String(bundle.files.length),
      },
    });
  } catch (error) {
    if (error instanceof ApiRouteError) {
      return errorResponse(error);
    }
    if (error instanceof ExportValidationError) {
      return Response.json(
        { error: error.message, issues: error.issues },
        { status: 422 },
      );
    }
    if (error instanceof SyntaxError) {
      return Response.json({ error: "JSON 请求体无效。" }, { status: 400 });
    }

    console.error("DraftCrate export failed", error);
    const publicMessage =
      error instanceof Error && error.message.startsWith("缺少 Facebook 模板")
        ? error.message
        : "导出失败，请检查本地模板并重试。";
    return Response.json(
      { error: publicMessage },
      { status: 500 },
    );
  }
}
