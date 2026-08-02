import { startDeviceLogin } from "@/lib/codex/auth";
import { errorResponse, ok } from "@/lib/server/api";
import { assertLocalRequest } from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertLocalRequest(request);
    const login = await startDeviceLogin();
    return ok(login);
  } catch (error) {
    return errorResponse(error);
  }
}
