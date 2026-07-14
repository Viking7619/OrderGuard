// Shared test utilities: an isolated, per-test audit log file, and a helper
// to read back the JSONL entries written to it.

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AuditEntry } from "../src/audit/types.js";
import type { TokenStore } from "../src/auth/tokenStore.js";

export async function makeTempAuditFile(): Promise<{ filePath: string; cleanup: () => Promise<void> }> {
  const dir = await mkdtemp(path.join(tmpdir(), "orderguard-audit-"));
  const filePath = path.join(dir, "audit.log");
  return {
    filePath,
    cleanup: async () => {
      await rm(dir, { recursive: true, force: true });
    },
  };
}

export async function readAuditEntries(filePath: string): Promise<AuditEntry[]> {
  const raw = await readFile(filePath, "utf-8");
  return raw
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as AuditEntry);
}

/** Demo token store used only in tests — never a real secret. */
export const TEST_TOKEN_STORE: TokenStore = {
  "test-token-customers-only": ["customers:read"],
  "test-token-orders-only": ["orders:read"],
  "test-token-both": ["customers:read", "orders:read"],
};
