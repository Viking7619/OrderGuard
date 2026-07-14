import { hashToken } from "./hashToken.js";
import type { Scope, TokenStore } from "./tokenStore.js";

export interface ScopeResolutionAllow {
  ok: true;
  scopes: Scope[];
  tokenId: string;
}

export interface ScopeResolutionDeny {
  ok: false;
  reason: "invalid_token";
  tokenId: string;
}

export type ScopeResolutionResult = ScopeResolutionAllow | ScopeResolutionDeny;

/**
 * Resolves a bearer token to its granted scopes against the given store.
 * Returns a structured allow/deny result — never throws on an unknown token.
 */
export function resolveScopes(token: string, store: TokenStore): ScopeResolutionResult {
  const tokenId = hashToken(token);
  const scopes = store[token];
  if (!scopes) {
    return { ok: false, reason: "invalid_token", tokenId };
  }
  return { ok: true, scopes, tokenId };
}
