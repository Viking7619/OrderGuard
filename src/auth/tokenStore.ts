// Loads and validates the token -> scopes[] mapping used by resolveScopes().
//
// The store itself is never hardcoded: it is supplied at process startup via
// the ORDERGUARD_TOKENS env var (a JSON object), which in local dev is set
// through a gitignored .env file (see .env.example) and in real deployments
// would be injected by the process manager / secret store. No token value
// ever appears in source.

import { z } from "zod";

// Known permission scopes for this server. Every new tool must declare one
// of these (never a bundled/generic scope) — see the mcp-tool-conventions
// skill. Extend this list when a new tool introduces a new scope.
export const KNOWN_SCOPES = ["customers:read", "orders:read"] as const;

export const ScopeSchema = z.enum(KNOWN_SCOPES);
export type Scope = z.infer<typeof ScopeSchema>;

const TokenStoreSchema = z.record(z.string().min(1), z.array(ScopeSchema).min(1));
export type TokenStore = z.infer<typeof TokenStoreSchema>;

export function parseTokenStore(raw: string): TokenStore {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (cause) {
    throw new Error("Token store is not valid JSON.", { cause });
  }
  return TokenStoreSchema.parse(json);
}

const DEFAULT_ENV_VAR = "ORDERGUARD_TOKENS";

/**
 * Loads the token store from an env var once, at server startup. Tool code
 * never reads process.env directly — the resolved TokenStore is passed in
 * as a dependency, which also keeps tests free of env-var coupling.
 */
export function loadTokenStoreFromEnv(envVarName: string = DEFAULT_ENV_VAR): TokenStore {
  const raw = process.env[envVarName];
  if (!raw) {
    throw new Error(
      `${envVarName} is not set. Provide a JSON object mapping token -> scopes[] ` +
        `(see .env.example) via a gitignored .env file or the process environment.`,
    );
  }
  return parseTokenStore(raw);
}
