# Step 12 — Deploy decision (resolved 2026-07-14)

## Finding
The build plan's Step 12 assumed `wrangler deploy` (Cloudflare Workers,
Option A) would work as-is. It does not, and would have failed immediately:

- `src/server.ts:57` uses `StdioServerTransport` from the MCP SDK — the
  server is built to run as a local long-lived Node process, communicating
  over stdin/stdout with a client that spawns it directly (exactly how
  `.mcp.json` launches it for Claude Code).
- The tools read `data/*.json` and append to `audit/audit.log` via plain
  Node `fs` calls against the local filesystem.
- Cloudflare Workers runs stateless HTTP `fetch` handlers in a V8 isolate —
  no stdin/stdout, no persistent local filesystem, no long-lived process.
- There is no `wrangler.toml` in the repo, and no Workers-compatible entry
  point exists to deploy.

Deploying this server to Workers as-is was never actually possible; it
would require a real re-architecture (swap to the MCP SDK's Streamable
HTTP/SSE transport, move `data/` and `audit/` storage to something
Workers can address, add a `wrangler.toml`), which is out of scope for
this session.

## Decision (Roberto, 2026-07-14)
Local stdio deployment **is** the correct and intended deployment model for
this server — that's how MCP servers are normally consumed: registered via
`.mcp.json` and launched on demand by the MCP client (Claude Code). No
Cloudflare/Docker deploy is needed to consider this project deployed.

Step 12 and Step 13 (from the original build plan) are marked **N/A —
superseded by this decision**. The evidence that the server works correctly
when launched the real way (a fresh Claude Code session reading `.mcp.json`
and calling the tool) is captured in `book-captures/step13/`, carried over
from the live verification already performed in this session (see
`book-captures/step10/demo_output.md` for the original Step 10 capture).

wrangler 4.110.0 was installed on Roberto's real machine and `wrangler
login` was completed successfully (OAuth authorization confirmed via
`welcome.developers.workers.dev/wrangler-oauth-consent-granted`), so the
tooling is available if a future session decides to do the HTTP-transport
rewrite and deploy for real. That work is not started.
