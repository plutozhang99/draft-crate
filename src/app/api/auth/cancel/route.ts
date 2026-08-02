import { cancelLogin } from "@/lib/codex/auth";
import { errorResponse, ok, ApiRouteError } from "@/lib/server/api";
import { assertLocalRequest } from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertLocalRequest(request);
    const body = (await request.json()) as { loginId?: unknown };
    if (typeof body.loginId !== "string" || !body.loginId.trim()) {
      throw new ApiRouteError("LOGIN_ID_REQUIRED", "A loginId is required.");
    }
    await cancelLogin(body.loginId);
    return ok({ cancelled: true });
  } catch (error) {
    return errorResponse(error);
  }
}
