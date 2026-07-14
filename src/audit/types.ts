export type AuditStatus = "allow" | "deny";

/**
 * One append-only audit record per tool call, success or failure.
 *
 * PII policy (F4): never include a raw token (use callerTokenId, a hash —
 * see auth/hashToken.ts) and never include a customer's email or any other
 * full result body. `result`, when present, is a redacted, non-PII summary
 * only (e.g. identifiers, counts) — never the raw tool response.
 */
export interface AuditEntry {
  timestamp: string; // ISO 8601
  callerTokenId: string;
  tool: string;
  params: Record<string, unknown>;
  status: AuditStatus;
  reason?: string;
  result?: Record<string, unknown>;
}
