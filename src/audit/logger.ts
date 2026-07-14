// Append-only JSONL audit sink. This is a deliberate, intended write — the
// read-only rule in CLAUDE.md applies to data/ only, never to audit/.

import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AuditEntry } from "./types.js";

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
// src/audit (dev) or dist/audit (built) are both two levels below the
// project root, so this resolves to <project root>/audit/audit.log either way.
const DEFAULT_AUDIT_FILE = path.resolve(moduleDir, "../../audit/audit.log");

const ENV_OVERRIDE_VAR = "ORDERGUARD_AUDIT_LOG_PATH";

function resolveDefaultAuditFilePath(): string {
  const override = process.env[ENV_OVERRIDE_VAR];
  if (!override) {
    return DEFAULT_AUDIT_FILE;
  }
  return path.isAbsolute(override) ? override : path.resolve(process.cwd(), override);
}

/**
 * Appends one audit entry as a JSON line. `filePath` defaults to
 * audit/audit.log (overridable via ORDERGUARD_AUDIT_LOG_PATH, primarily for
 * test isolation) — callers should not normally need to pass it.
 */
export async function logCall(entry: AuditEntry, filePath: string = resolveDefaultAuditFilePath()): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await appendFile(filePath, `${JSON.stringify(entry)}\n`, "utf-8");
}

export function getDefaultAuditFilePath(): string {
  return resolveDefaultAuditFilePath();
}
