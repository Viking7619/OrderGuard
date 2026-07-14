# Step 6 — Planner output: first feature (list_orders + get_customer)

Prompt given to the planner subagent (verbatim):
"Plan the first feature for OrderGuard ... two read-only MCP tools, `list_orders`
(with an optional `status` filter) and `get_customer` (by `id`), both gated by
bearer-token auth. `list_orders` resolves to scope `orders:read`; `get_customer`
resolves to scope `customers:read`. ... Do not write any code yourself..."

## Repo state (what server-builder inherits)

- **Dataset** (read-only, already present):
  - `data/customers.json` — 18 customers, shape `{ id, name, email, tier }`. `id` format `cust_NNN`. `email` is PII.
  - `data/orders.json` — 46 orders, shape `{ id, customerId, items[], total, status, createdAt }`. `id` format `ord_NNNN`. Observed `status` values: `pending`, `processing`, `shipped`, `delivered`, `cancelled`.
- **Config as code**: `.claude/settings.json` registers a PreToolUse hook `.claude/hooks/guard_config_as_code.js` that blocks Edit/Write on `.env`, `.mcp.json`, `.claude/settings.json`, and blocks constant-assigned hardcoded secrets unless an inline `// confirm-reviewed` marker is present. Server-builder must not hardcode tokens.
- **tsconfig.json is strict**: `"module": "nodenext"` (ESM — relative imports need `.js` extensions), `"verbatimModuleSyntax": true`, `"noUncheckedIndexedAccess": true`, `"exactOptionalPropertyTypes": true`, `"strict": true`. `rootDir` `./src`, `outDir` `./dist`. `package.json` `"type": "module"`, `main: dist/server.js`.
- **No test runner installed** — devDependencies are only `typescript`, `tsx`, `@types/node`. See flag F5.

## Flags / ambiguities raised by the planner

- **F1 (biggest)** — How is the bearer token delivered per call? Stdio MCP calls (the transport implied by steps 9-10) don't natively carry an HTTP `Authorization` header. Three options: (a) explicit `token` arg on each tool call [planner's recommendation — keeps stdio + Inspector working, makes allow/deny tests trivial], (b) real HTTP transport with `Authorization` header, (c) one token read from env at startup for the whole server. **Needs a decision before Step 7 coding starts.**
- **F2** — Where do valid tokens and their scope mappings live? Must be an uncommitted source (env var / gitignored file) since secrets can't be hardcoded. Suggested minimum: at least two demo tokens, one per scope, so each tool has a genuine wrong-scope deny case.
- **F3** — Audit log is a write, and it's an intended/legitimate one — CLAUDE.md's read-only rule applies to `data/` only, not to the audit sink. Needs a confirmed path (e.g. `audit/audit.log`, append-only JSONL).
- **F4** — PII redaction: audit entries must redact `email`; recommendation is the tool response returns the full customer record, but audit never logs full result bodies, only status + identifiers.
- **F5** — No test runner installed. Recommendation: Node's built-in `node:test` via `tsx` (no new dependency) over adding `vitest`.
- **F6** — `list_orders` has no `customerId` filter in the spec — confirmed as "all orders, optionally status-filtered," no implicit per-customer scoping.
- **F7** — Invalid `status` value: recommend hard zod `z.enum([...]).optional()` rejection, logged as a denial, not silent empty-result.

## Ordered task list for server-builder

1. Shared types + data loaders (`src/data/`) — `Customer`/`Order`/`OrderItem` types, `OrderStatus` union, read-only loaders for `data/customers.json` and `data/orders.json`.
2. Auth / token resolution (`src/auth/`) — `resolveScopes(token)`, `requireScope(callerScopes, requiredScope)`, structured allow/deny results.
3. Append-only audit logger (`src/audit/`) — `logCall(entry)` used by every tool path, JSONL to the audit sink (not `data/`).
4. `get_customer` tool (`src/tools/get_customer.ts`) — scope `customers:read`, zod-validated `id`, full minimal-flow (validate → auth → scope check → read → log), every path audited, `email` redacted in audit.
5. `list_orders` tool (`src/tools/list_orders.ts`) — scope `orders:read`, zod-validated optional `status` enum, same flow, all-orders + optional filter (F6), every path audited.
6. Server entrypoint (`src/server.ts`) — instantiate MCP server, register both tools, wire transport per F1 resolution, `npm run build` → `dist/server.js`.
7. Tests (`tests/`) — one allowed + one denied call per tool per mcp-tool-conventions skill; assert audit entries written for both allow and deny, and that `email` is redacted.
8. Verification — `npm run build` clean under strict tsconfig, `npm test` passes, confirm no write path touches `data/` and no hardcoded token trips the guard hook. Leaves a documented seam for the future rate-limit step (build plan step 8).

Dependency order: 1 → 2 & 3 (parallel) → 4 & 5 (parallel) → 6 → 7 → 8.

## Planner's own bottom line
"The single most important thing to resolve before coding is F1 (how the
bearer token reaches each call), because it determines the shape of the auth
module, the zod schemas, and the tests."

## Ambiguities resolved by Roberto (before Step 7)

- **F1 — token delivery**: explicit `token` argument on each tool call, validated by zod. Keeps stdio transport (MCP Inspector at Step 9, `.mcp.json` at Step 10) working, and makes allow/deny tests straightforward.
- **F2 — token-to-scope store**: an env var holding a JSON blob (token → scopes), loaded at server startup, never committed.
- **F3 — audit log sink**: `audit/audit.log`, append-only JSONL. Already covered by the existing `.gitignore` `*.log` pattern (matches at any depth), so no `.gitignore` change needed.

F4 (PII redaction), F5 (test runner: node:test via tsx), F6 (no customerId filter on list_orders), F7 (hard zod enum rejection on invalid status) — planner's recommendations stand as proposed; server-builder should follow them in Step 7 and flag if anything doesn't fit during implementation.
