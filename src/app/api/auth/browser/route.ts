import { startBrowserLogin } from "@/lib/codex/auth";
import { errorResponse, ok } from "@/lib/server/api";
import { assertLocalRequest } from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertLocalRequest(request);
    const login = await startBrowserLogin();
    return ok({ ...login, url: login.authUrl });
  } catch (error) {
    return errorResponse(error);
  }
}
