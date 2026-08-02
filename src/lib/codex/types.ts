export const CODEX_MODEL = "gpt-5.6-sol" as const;

export type JsonObject = Record<string, unknown>;

export interface RpcNotification {
  method: string;
  params?: JsonObject;
}

export interface CodexAccount {
  type: string;
  email?: string | null;
  planType?: string | null;
  [key: string]: unknown;
}

export interface AccountReadResult {
  account: CodexAccount | null;
  requiresOpenaiAuth?: boolean;
  [key: string]: unknown;
}

export interface BrowserLoginResult {
  type: "chatgpt";
  loginId: string;
  authUrl: string;
}

export interface DeviceLoginResult {
  type: "chatgptDeviceCode";
  loginId: string;
  verificationUrl: string;
  userCode: string;
}

export interface LoginCompletion {
  loginId: string | null;
  success: boolean;
  error: string | null;
  completedAt: string;
}

export interface ThreadStartResult {
  thread: {
    id: string;
    [key: string]: unknown;
  };
}

export interface TurnStartResult {
  turn: {
    id: string;
    status?: string;
    [key: string]: unknown;
  };
}

export type CodexInput =
  | { type: "text"; text: string; text_elements: [] }
  | { type: "localImage"; path: string };

export interface RunCodexTurnOptions {
  cwd: string;
  input: CodexInput[];
  outputSchema: JsonObject;
  timeoutMs?: number;
}
