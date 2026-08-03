import { requireAccount } from "@/lib/codex/auth";
import { listCodexModels } from "@/lib/codex/models";
import { errorResponse, ok } from "@/lib/server/api";
import { assertLocalRequest } from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    assertLocalRequest(request);
    await requireAccount();
    return ok(await listCodexModels());
  } catch (error) {
    return errorResponse(error);
  }
}
