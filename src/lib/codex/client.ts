import "server-only";

import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import path from "node:path";
import { createInterface, type Interface as ReadlineInterface } from "node:readline";

import { prepareCodexHome } from "../server/codex-home";
import { CodexError } from "./errors";
import type { JsonObject, LoginCompletion, RpcNotification } from "./types";

const ALLOWED_RPC_METHODS = new Set([
  "account/read",
  "account/login/start",
  "account/login/cancel",
  "account/logout",
  "model/list",
  "thread/start",
  "turn/start",
  "turn/interrupt",
]);

const START_TIMEOUT_MS = 15_000;
const RPC_TIMEOUT_MS = 30_000;
const MAX_STDERR_LINES = 20;

interface RpcResponse {
  id: number;
  result?: unknown;
  error?: { code?: number; message?: string; data?: unknown };
}

interface PendingRequest {
  resolve(value: unknown): void;
  reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>;
}

type NotificationListener = (notification: RpcNotification) => void;

function safeDiagnostic(value: string): string {
  return value
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(
      /([?&](?:code|token|access_token|refresh_token|state|code_challenge|login_id)=)[^&\s]+/gi,
      "$1[redacted]",
    )
    .slice(0, 800);
}

export class CodexAppServerClient {
  private child: ChildProcessWithoutNullStreams | null = null;
  private reader: ReadlineInterface | null = null;
  private startPromise: Promise<void> | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, PendingRequest>();
  private readonly listeners = new Set<NotificationListener>();
  private readonly stderrLines: string[] = [];
  private latestLoginCompletion: LoginCompletion | null = null;

  async ensureStarted(): Promise<void> {
    if (this.child && this.child.exitCode === null && !this.child.killed) return;
    if (this.startPromise) return this.startPromise;

    this.startPromise = this.start().finally(() => {
      this.startPromise = null;
    });
    return this.startPromise;
  }

  async rpc<T>(method: string, params?: JsonObject, timeoutMs = RPC_TIMEOUT_MS): Promise<T> {
    if (!ALLOWED_RPC_METHODS.has(method)) {
      throw new CodexError(
        "CODEX_PROTOCOL_ERROR",
        `The Codex RPC method '${method}' is not allowed by this application.`,
      );
    }

    await this.ensureStarted();
    return this.sendRequest<T>(method, params, timeoutMs);
  }

  subscribe(listener: NotificationListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getLatestLoginCompletion(): LoginCompletion | null {
    return this.latestLoginCompletion;
  }

  async stop(): Promise<void> {
    const child = this.child;
    this.child = null;
    this.reader?.close();
    this.reader = null;
    this.rejectAll(new CodexError("CODEX_EXITED", "The Codex app-server was stopped."));
    if (child && child.exitCode === null && !child.killed) child.kill("SIGTERM");
  }

  private async start(): Promise<void> {
    const codexHome = await prepareCodexHome();
    const configuredBinary = process.env.CODEX_BINARY?.trim();
    const binary = configuredBinary
      ? path.resolve(configuredBinary)
      : path.join(
          process.cwd(),
          "node_modules",
          ".bin",
          process.platform === "win32" ? "codex.cmd" : "codex",
        );

    let child: ChildProcessWithoutNullStreams;
    try {
      child = spawn(binary, ["app-server", "--listen", "stdio://"], {
        cwd: process.cwd(),
        env: { ...process.env, CODEX_HOME: codexHome },
        stdio: ["pipe", "pipe", "pipe"],
        shell: process.platform === "win32",
      });
    } catch (error) {
      throw new CodexError(
        "CODEX_START_FAILED",
        "Codex could not be started. Run npm install to install the local @openai/codex executable, or set CODEX_BINARY to an explicit path.",
        error instanceof Error ? error.message : String(error),
      );
    }

    this.child = child;
    this.reader = createInterface({ input: child.stdout });
    this.reader.on("line", (line) => this.handleLine(line));
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string | Buffer) => this.captureStderr(String(chunk)));
    child.on("exit", (code, signal) => this.handleExit(code, signal));

    const spawnReady = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(
          new CodexError(
            "CODEX_START_FAILED",
            "Timed out while starting the Codex app-server.",
            this.diagnostics(),
          ),
        );
      }, START_TIMEOUT_MS);

      child.once("spawn", () => {
        clearTimeout(timer);
        resolve();
      });
      child.once("error", (error) => {
        clearTimeout(timer);
        const code = (error as NodeJS.ErrnoException).code;
        reject(
          new CodexError(
            code === "ENOENT" ? "CODEX_UNAVAILABLE" : "CODEX_START_FAILED",
            code === "ENOENT"
              ? "Codex is unavailable. Run npm install to install the project-local @openai/codex executable, or set CODEX_BINARY to an explicit path."
              : "Codex app-server failed to start.",
            error.message,
          ),
        );
      });
    });

    try {
      await spawnReady;
      await this.sendRequest(
        "initialize",
        {
          clientInfo: {
            name: "draftcrate_local",
            title: "DraftCrate",
            version: "0.1.0",
          },
          capabilities: null,
        },
        START_TIMEOUT_MS,
      );
      this.sendNotification("initialized", {});
    } catch (error) {
      await this.stop();
      throw error;
    }
  }

  private sendRequest<T>(method: string, params?: JsonObject, timeoutMs = RPC_TIMEOUT_MS): Promise<T> {
    const child = this.child;
    if (!child || child.exitCode !== null || child.killed) {
      return Promise.reject(
        new CodexError("CODEX_EXITED", "The Codex app-server is not running."),
      );
    }

    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(
          new CodexError(
            "CODEX_TIMEOUT",
            `Codex did not respond to '${method}' within ${timeoutMs} ms.`,
          ),
        );
      }, timeoutMs);

      this.pending.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timer,
      });

      child.stdin.write(`${JSON.stringify({ method, id, params: params ?? {} })}\n`, (error) => {
        if (!error) return;
        const pending = this.pending.get(id);
        if (!pending) return;
        clearTimeout(pending.timer);
        this.pending.delete(id);
        pending.reject(
          new CodexError("CODEX_EXITED", `Failed to send '${method}' to Codex.`, error.message),
        );
      });
    });
  }

  private sendNotification(method: string, params?: JsonObject): void {
    const child = this.child;
    if (!child || child.exitCode !== null || child.killed) return;
    child.stdin.write(`${JSON.stringify({ method, params: params ?? {} })}\n`);
  }

  private handleLine(line: string): void {
    let message: RpcResponse | RpcNotification;
    try {
      message = JSON.parse(line) as RpcResponse | RpcNotification;
    } catch {
      this.captureStderr(`Invalid JSON from app-server: ${safeDiagnostic(line)}`);
      return;
    }

    if ("id" in message && typeof message.id === "number") {
      const pending = this.pending.get(message.id);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.pending.delete(message.id);
      if (message.error) {
        pending.reject(
          new CodexError(
            "CODEX_RPC_ERROR",
            safeDiagnostic(message.error.message || "Codex returned an RPC error."),
            { code: message.error.code },
          ),
        );
      } else {
        pending.resolve(message.result);
      }
      return;
    }

    if (!("method" in message) || typeof message.method !== "string") return;
    const notification = message as RpcNotification;
    if (notification.method === "account/login/completed") {
      const params = notification.params ?? {};
      this.latestLoginCompletion = {
        loginId: typeof params.loginId === "string" ? params.loginId : null,
        success: params.success === true,
        error: typeof params.error === "string" ? params.error : null,
        completedAt: new Date().toISOString(),
      };
    }
    for (const listener of this.listeners) listener(notification);
  }

  private captureStderr(chunk: string): void {
    for (const line of chunk.split(/\r?\n/)) {
      if (!line.trim()) continue;
      this.stderrLines.push(safeDiagnostic(line));
      if (this.stderrLines.length > MAX_STDERR_LINES) this.stderrLines.shift();
    }
  }

  private diagnostics(): string[] {
    return [...this.stderrLines];
  }

  private handleExit(code: number | null, signal: NodeJS.Signals | null): void {
    if (!this.child) return;
    this.child = null;
    this.reader?.close();
    this.reader = null;
    this.rejectAll(
      new CodexError(
        "CODEX_EXITED",
        "The Codex app-server exited unexpectedly.",
        { code, signal, diagnostics: this.diagnostics() },
      ),
    );
  }

  private rejectAll(error: Error): void {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }
}

declare global {
  var __draftCrateCodexClient: CodexAppServerClient | undefined;
  var __draftCrateCodexCleanupInstalled: boolean | undefined;
}

export function getCodexClient(): CodexAppServerClient {
  if (!globalThis.__draftCrateCodexClient) {
    globalThis.__draftCrateCodexClient = new CodexAppServerClient();
  }

  if (!globalThis.__draftCrateCodexCleanupInstalled) {
    globalThis.__draftCrateCodexCleanupInstalled = true;
    const cleanup = () => void globalThis.__draftCrateCodexClient?.stop();
    process.once("SIGINT", cleanup);
    process.once("SIGTERM", cleanup);
    process.once("beforeExit", cleanup);
  }

  return globalThis.__draftCrateCodexClient;
}
