> **Superseded 2026-07-14** — see `deploy_decision.md` in this folder.
> Local stdio deployment was chosen as the final model; Cloudflare Workers
> deploy was found to be architecturally incompatible with this server
> (stdio transport + local fs) and was dropped, not merely delayed. The
> plan below is kept for history only.

# Step 12 — paused, resume point for next session

Session paused here by Roberto's explicit choice. Nothing left in an
inconsistent state — steps 1-9 and 11 are fully done and captured; step 10
has one outstanding manual sub-task; step 12 (deploy) has not been started
beyond checking tool availability.

## Environment check done tonight
- `wrangler`: not installed (`which wrangler` -> not found).
- `docker`: not installed (`which docker` -> not found, no Docker daemon).

## Decision
Deploy path = **Option A, Cloudflare Workers**. Plan for next session:
1. I install wrangler: `npm install -g wrangler`.
2. Roberto runs `wrangler login` himself (interactive Cloudflare OAuth — not
   something I can do on his behalf).
3. I run `wrangler deploy` (or propose the correct current syntax if it's
   changed since the build plan was written — flag rather than guess, per
   the build plan's own rule).
4. Then Step 13 (live end-to-end proof against the deployed URL) becomes
   possible.

## Also still outstanding from Step 10
`.mcp.json` is registered (`C:\Users\RManca\Documents\WFLOW automazione\OrderGuard\.mcp.json`),
but a genuinely live Claude Code session using the `orderguard` tool for
real has not been demonstrated — that requires Roberto to open a **new**
Claude Code session in this project folder (this running session can't
hot-reload its own MCP registrations), then ask it to list a specific
customer's orders via the tool, for real. Worth doing either before or
alongside Step 12/13 next time.

## Still fully open
- Step 13 — depends on Step 12's deploy succeeding.
- Step 14 — cost/usage panel screenshot, needs Roberto to provide it.
- Step 15 — `git commit` + `gh repo create --public --push`. This needs
  Roberto's explicit go-ahead when we get there (publishing a public repo
  and pushing code are not auto-approved actions).

## State of the repo (all real, all verified tonight)
- Feature 1 (`get_customer`, `list_orders`) + feature 2 (rate limiting):
  implemented, code-reviewed, unit-tested (9/9 passing), and live-tested
  against the real compiled server multiple times.
- Security audit (Appendix B): all 8 items PASS, 4 non-blocking hardening
  notes recorded in `book-captures/step11/audit_appendix_b.md`.
- No commits yet in git — everything is still untracked, nothing pushed
  anywhere. `.env` (real demo tokens) is confirmed gitignored.
- `.claude/settings.local.json` permission allowlist was broadened tonight
  to cut down on repeated approval prompts for routine npm/node/git-read
  commands.

Nothing needs cleanup before closing — safe to pick up directly from here.
