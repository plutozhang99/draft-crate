import { readAccount } from "@/lib/codex/auth";
import { getCodexClient } from "@/lib/codex/client";
import { errorResponse, ok } from "@/lib/server/api";
import { assertLocalRequest } from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    assertLocalRequest(request);
    const forceRefresh = new URL(request.url).searchParams.get("refresh") === "true";
    const account = await readAccount(forceRefresh);
    return ok({
      connected: Boolean(account.account) || account.requiresOpenaiAuth === false,
      authenticated: Boolean(account.account) || account.requiresOpenaiAuth === false,
      account: account.account,
      email: typeof account.account?.email === "string" ? account.account.email : undefined,
      accountLabel:
        typeof account.account?.email === "string"
          ? account.account.email
          : typeof account.account?.planType === "string"
            ? `ChatGPT ${account.account.planType}`
            : undefined,
      requiresOpenaiAuth: account.requiresOpenaiAuth ?? true,
      loginCompletion: getCodexClient().getLatestLoginCompletion(),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
