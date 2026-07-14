# OrderGuard — Project Instructions

## What it is
Read-only MCP server exposing a simulated business database (customers, orders) with authentication, per-tool permission scoping, append-only audit logging, and rate limiting. No write operations exist by design — this server only ever reads.

## Stack
TypeScript + official MCP SDK (@modelcontextprotocol/sdk) + zod (schema validation). Local dataset in data/ (JSON, simulated, no real data). No paid API beyond the Claude Code subscription already in use.

## Always-active rules
- Every new tool requires: an explicit permission scope declared in its definition, input validated with zod, and an audit log entry on every call (success or failure) — no exceptions.
- Treat configuration as code: any change to .mcp.json, .claude/settings.json, or auth/secrets handling gets the same scrutiny as a change to application logic (see hook in .claude/settings.json).
- Never hardcode secrets/tokens in source files — see skill "mcp-tool-conventions" and the config-as-code guard hook.
- This server is read-only: no tool may mutate data/. If a feature seems to require a write, flag it instead of implementing it.

## Folder structure
src/tools/ (one file per MCP tool), src/auth/ (token check + permission scoping), src/audit/ (append-only logger), src/rate-limit/, data/ (simulated dataset), tests/

## Minimal flow
1. Client sends a tool call with a bearer token
2. auth/ validates the token and resolves the caller's allowed scopes
3. The tool checks its own required scope against the caller's scopes
4. rate-limit/ checks the caller hasn't exceeded its quota
5. On allow: the tool reads from data/, audit/ logs the call (caller, tool, params, result status, timestamp)
6. On deny (auth/scope/rate-limit failure): audit/ still logs the attempt, with the denial reason
