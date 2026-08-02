import { logout } from "@/lib/codex/auth";
import { errorResponse, ok } from "@/lib/server/api";
import { assertLocalRequest } from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertLocalRequest(request);
    await logout();
    return ok({ authenticated: false });
  } catch (error) {
    return errorResponse(error);
  }
}
