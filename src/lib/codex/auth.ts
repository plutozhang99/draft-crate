import "server-only";

import { getCodexClient } from "./client";
import { CodexError } from "./errors";
import type {
  AccountReadResult,
  BrowserLoginResult,
  DeviceLoginResult,
} from "./types";

export async function readAccount(forceRefresh = false): Promise<AccountReadResult> {
  return getCodexClient().rpc<AccountReadResult>("account/read", {
    refreshToken: forceRefresh,
  });
}

export async function requireAccount(): Promise<AccountReadResult> {
  const result = await readAccount(false);
  if (!result.account && result.requiresOpenaiAuth !== false) {
    throw new CodexError(
      "CODEX_NOT_AUTHENTICATED",
      "Sign in with ChatGPT before analyzing items or generating copy.",
    );
  }
  return result;
}

export async function startBrowserLogin(): Promise<BrowserLoginResult> {
  return getCodexClient().rpc<BrowserLoginResult>("account/login/start", {
    type: "chatgpt",
    useHostedLoginSuccessPage: true,
    appBrand: "chatgpt",
  });
}

export async function startDeviceLogin(): Promise<DeviceLoginResult> {
  return getCodexClient().rpc<DeviceLoginResult>("account/login/start", {
    type: "chatgptDeviceCode",
  });
}

export async function cancelLogin(loginId: string): Promise<void> {
  await getCodexClient().rpc("account/login/cancel", { loginId });
}

export async function logout(): Promise<void> {
  await getCodexClient().rpc("account/logout", {});
}
