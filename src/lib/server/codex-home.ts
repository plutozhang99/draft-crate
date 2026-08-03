import "server-only";

import { access, chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const MANAGED_VALUES = new Map([
  ["cli_auth_credentials_store", 'cli_auth_credentials_store = "keyring"'],
  ["web_search", 'web_search = "live"'],
]);

function applicationCodexHome(name: string, unixName: string): string {
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", name, "codex");
  }
  return path.join(os.homedir(), unixName, "codex");
}

async function defaultCodexHome(): Promise<string> {
  const configured = process.env.DRAFTCRATE_CODEX_HOME?.trim();
  if (configured) return path.resolve(configured);

  // Deprecated compatibility fallback: preserve existing configured Codex homes.
  const legacyConfigured = process.env.BOX_TO_LIST_CODEX_HOME?.trim();
  if (legacyConfigured) return path.resolve(legacyConfigured);

  const canonical = applicationCodexHome("DraftCrate", ".draftcrate");
  try {
    await access(canonical);
    return canonical;
  } catch {
    // Continue to the one-time legacy location discovery below.
  }

  // Deprecated compatibility fallback: retain existing auth/config data in the former default home.
  const legacy = applicationCodexHome("Box to List", ".box-to-list");
  try {
    await access(legacy);
    return legacy;
  } catch {
    return canonical;
  }
}

function withManagedSettings(source: string): string {
  const seen = new Set<string>();
  const lines = source.split(/\r?\n/).map((line) => {
    const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=/);
    const key = match?.[1];
    if (!key || !MANAGED_VALUES.has(key)) return line;
    seen.add(key);
    return MANAGED_VALUES.get(key)!;
  });

  for (const [key, value] of MANAGED_VALUES) {
    if (!seen.has(key)) lines.unshift(value);
  }

  return `${lines.filter((line, index, all) => {
    if (line !== "") return true;
    return index > 0 && index < all.length - 1;
  }).join("\n").trim()}\n`;
}

export async function prepareCodexHome(): Promise<string> {
  const codexHome = await defaultCodexHome();
  await mkdir(codexHome, { recursive: true, mode: 0o700 });
  await chmod(codexHome, 0o700).catch(() => undefined);

  const configPath = path.join(codexHome, "config.toml");
  let current = "";
  try {
    current = await readFile(configPath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  const next = withManagedSettings(current);
  if (next !== current) {
    await writeFile(configPath, next, { encoding: "utf8", mode: 0o600 });
  }
  await chmod(configPath, 0o600).catch(() => undefined);
  return codexHome;
}
