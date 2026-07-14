import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { requireScope } from "../auth/requireScope.js";
import { resolveScopes } from "../auth/resolveScopes.js";
import { hashToken } from "../auth/hashToken.js";
import type { TokenStore } from "../auth/tokenStore.js";
import { checkRateLimit } from "../rate-limit/index.js";
import { logCall } from "../audit/logger.js";
import type { AuditEntry } from "../audit/types.js";
import { findOrders } from "../data/loaders.js";
import { ORDER_STATUSES } from "../data/types.js";

export const LIST_ORDERS_TOOL_NAME = "list_orders";
export const LIST_ORDERS_SCOPE = "orders:read" as const;

// F7: an out-of-enum status is a hard zod validation rejection (a denial),
// not a silent empty result.
const OrderStatusSchema = z.enum(ORDER_STATUSES);

export const listOrdersInputShape = {
  token: z.string().min(1, "token is required"),
  status: OrderStatusSchema.optional(),
};

const ListOrdersInputSchema = z.object(listOrdersInputShape);
export type ListOrdersInput = z.infer<typeof ListOrdersInputSchema>;

export interface ListOrdersDeps {
  tokenStore: TokenStore;
  /** Overrides the audit sink path — intended for tests only. */
  auditFilePath?: string;
}

function textResult(text: string, isError = false): CallToolResult {
  return { content: [{ type: "text", text }], isError };
}

function tokenIdFromRawInput(rawInput: unknown): string {
  if (typeof rawInput === "object" && rawInput !== null && "token" in rawInput) {
    const maybeToken = (rawInput as Record<string, unknown>).token;
    if (typeof maybeToken === "string" && maybeToken.length > 0) {
      return hashToken(maybeToken);
    }
  }
  return "unknown";
}

function redactedParams(rawInput: unknown): Record<string, unknown> {
  if (typeof rawInput !== "object" || rawInput === null) {
    return {};
  }
  const { token: _token, ...rest } = rawInput as Record<string, unknown>;
  return rest;
}

async function audit(
  deps: ListOrdersDeps,
  entry: Omit<AuditEntry, "timestamp" | "tool">,
): Promise<void> {
  const fullEntry: AuditEntry = {
    timestamp: new Date().toISOString(),
    tool: LIST_ORDERS_TOOL_NAME,
    ...entry,
  };
  if (deps.auditFilePath) {
    await logCall(fullEntry, deps.auditFilePath);
  } else {
    await logCall(fullEntry);
  }
}

/**
 * Full minimal flow for list_orders: validate -> resolve token/scopes ->
 * check scope -> rate limit -> read -> respond. No customerId filter (F6):
 * all orders, optionally filtered by status. Every path logs to audit.
 */
export async function runListOrders(rawInput: unknown, deps: ListOrdersDeps): Promise<CallToolResult> {
  const parsed = ListOrdersInputSchema.safeParse(rawInput);

  if (!parsed.success) {
    await audit(deps, {
      callerTokenId: tokenIdFromRawInput(rawInput),
      params: redactedParams(rawInput),
      status: "deny",
      reason: `invalid_input: ${parsed.error.issues.map((issue) => issue.message).join("; ")}`,
    });
    return textResult("Invalid input.", true);
  }

  const { token, status } = parsed.data;
  const params: Record<string, unknown> = status ? { status } : {};
  const scopeResolution = resolveScopes(token, deps.tokenStore);

  if (!scopeResolution.ok) {
    await audit(deps, {
      callerTokenId: scopeResolution.tokenId,
      params,
      status: "deny",
      reason: scopeResolution.reason,
    });
    return textResult("Unauthorized: invalid token.", true);
  }

  const scopeCheck = requireScope(scopeResolution.scopes, LIST_ORDERS_SCOPE);

  if (!scopeCheck.ok) {
    await audit(deps, {
      callerTokenId: scopeResolution.tokenId,
      params,
      status: "deny",
      reason: scopeCheck.reason,
    });
    return textResult(`Forbidden: token lacks required scope "${LIST_ORDERS_SCOPE}".`, true);
  }

  const rateLimitCheck = checkRateLimit(scopeResolution.tokenId, LIST_ORDERS_TOOL_NAME);

  if (!rateLimitCheck.ok) {
    await audit(deps, {
      callerTokenId: scopeResolution.tokenId,
      params,
      status: "deny",
      reason: rateLimitCheck.reason,
    });
    return textResult("Rate limit exceeded.", true);
  }

  const orders = findOrders(status);

  // Orders carry no PII (product names / SKUs, not customer data), so no
  // redaction is needed here beyond never logging the full body — only a
  // count summary, per the "status + identifiers, not full result bodies"
  // audit policy.
  await audit(deps, {
    callerTokenId: scopeResolution.tokenId,
    params,
    status: "allow",
    result: { count: orders.length },
  });

  return textResult(JSON.stringify(orders));
}
