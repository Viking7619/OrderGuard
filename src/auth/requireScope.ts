import type { Scope } from "./tokenStore.js";

export interface ScopeCheckAllow {
  ok: true;
}

export interface ScopeCheckDeny {
  ok: false;
  reason: "missing_scope";
}

export type ScopeCheckResult = ScopeCheckAllow | ScopeCheckDeny;

/**
 * Checks a caller's resolved scopes against a single required scope.
 * Each tool declares exactly one required scope — never a bundled/generic one.
 */
export function requireScope(callerScopes: readonly Scope[], required: Scope): ScopeCheckResult {
  if (callerScopes.includes(required)) {
    return { ok: true };
  }
  return { ok: false, reason: "missing_scope" };
}
