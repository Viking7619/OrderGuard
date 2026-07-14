import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { requireScope } from "../auth/requireScope.js";
import { resolveScopes } from "../auth/resolveScopes.js";
import { hashToken } from "../auth/hashToken.js";
import type { TokenStore } from "../auth/tokenStore.js";
import { checkRateLimit } from "../rate-limit/index.js";
import { logCall } from "../audit/logger.js";
import type { AuditEntry } from "../audit/types.js";
import { findCustomerById } from "../data/loaders.js";

export const GET_CUSTOMER_TOOL_NAME = "get_customer";
export const GET_CUSTOMER_SCOPE = "customers:read" as const;

// Raw zod shape (per key) — this is what the MCP SDK's registerTool expects
// for inputSchema, and it also backs the full object schema used to
// validate input directly in tests / the pure handler below.
export const getCustomerInputShape = {
  token: z.string().min(1, "token is required"),
  id: z.string().min(1, "id is required"),
};

const GetCustomerInputSchema = z.object(getCustomerInputShape);
export type GetCustomerInput = z.infer<typeof GetCustomerInputSchema>;

export interface GetCustomerDeps {
  tokenStore: TokenStore;
  /** Overrides the audit sink path — intended for tests only. */
  auditFilePath?: string;
}

function textResult(text: string, isError = false): CallToolResult {
  return { content: [{ type: "text", text }], isError };
}

/** Best-effort token id for audit correlation even when input fails validation. */
function tokenIdFromRawInput(rawInput: unknown): string {
  if (typeof rawInput === "object" && rawInput !== null && "token" in rawInput) {
    const maybeToken = (rawInput as Record<string, unknown>).token;
    if (typeof maybeToken === "string" && maybeToken.length > 0) {
      return hashToken(maybeToken);
    }
  }
  return "unknown";
}

/** Strips the raw token out of params before they're ever logged. */
function redactedParams(rawInput: unknown): Record<string, unknown> {
  if (typeof rawInput !== "object" || rawInput === null) {
    return {};
  }
  const { token: _token, ...rest } = rawInput as Record<string, unknown>;
  return rest;
}

async function audit(
  deps: GetCustomerDeps,
  entry: Omit<AuditEntry, "timestamp" | "tool">,
): Promise<void> {
  const fullEntry: AuditEntry = {
    timestamp: new Date().toISOString(),
    tool: GET_CUSTOMER_TOOL_NAME,
    ...entry,
  };
  if (deps.auditFilePath) {
    await logCall(fullEntry, deps.auditFilePath);
  } else {
    await logCall(fullEntry);
  }
}

/**
 * Full minimal flow for get_customer: validate -> resolve token/scopes ->
 * check scope -> rate limit -> read -> respond. Every path logs to audit,
 * allow or deny, per mcp-tool-conventions.
 */
export async function runGetCustomer(rawInput: unknown, deps: GetCustomerDeps): Promise<CallToolResult> {
  const parsed = GetCustomerInputSchema.safeParse(rawInput);

  if (!parsed.success) {
    await audit(deps, {
      callerTokenId: tokenIdFromRawInput(rawInput),
      params: redactedParams(rawInput),
      status: "deny",
      reason: `invalid_input: ${parsed.error.issues.map((issue) => issue.message).join("; ")}`,
    });
    return textResult("Invalid input.", true);
  }

  const { token, id } = parsed.data;
  const scopeResolution = resolveScopes(token, deps.tokenStore);

  if (!scopeResolution.ok) {
    await audit(deps, {
      callerTokenId: scopeResolution.tokenId,
      params: { id },
      status: "deny",
      reason: scopeResolution.reason,
    });
    return textResult("Unauthorized: invalid token.", true);
  }

  const scopeCheck = requireScope(scopeResolution.scopes, GET_CUSTOMER_SCOPE);

  if (!scopeCheck.ok) {
    await audit(deps, {
      callerTokenId: scopeResolution.tokenId,
      params: { id },
      status: "deny",
      reason: scopeCheck.reason,
    });
    return textResult(`Forbidden: token lacks required scope "${GET_CUSTOMER_SCOPE}".`, true);
  }

  const rateLimitCheck = checkRateLimit(scopeResolution.tokenId, GET_CUSTOMER_TOOL_NAME);

  if (!rateLimitCheck.ok) {
    await audit(deps, {
      callerTokenId: scopeResolution.tokenId,
      params: { id },
      status: "deny",
      reason: rateLimitCheck.reason,
    });
    return textResult("Rate limit exceeded.", true);
  }

  const customer = findCustomerById(id);

  if (!customer) {
    await audit(deps, {
      callerTokenId: scopeResolution.tokenId,
      params: { id },
      status: "allow",
      reason: "not_found",
    });
    return textResult(`Customer "${id}" not found.`, true);
  }

  // PII redaction (F4): the tool response carries the full customer record,
  // but the audit trail never does — only non-PII identifiers, and
  // explicitly never `email`.
  await audit(deps, {
    callerTokenId: scopeResolution.tokenId,
    params: { id },
    status: "allow",
    result: { customerId: customer.id, tier: customer.tier },
  });

  return textResult(JSON.stringify(customer));
}
