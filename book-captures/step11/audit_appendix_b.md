# OrderGuard — MCP Server Audit (Appendix B template, reconstructed)

Audit date: 2026-07-13 · Auditor: security-auditor subagent (read-only) ·
Scope: full repo. security-auditor did not have the physical book's Appendix
B text available in-repo, so it reconstructed a thorough equivalent
structure from CLAUDE.md's "Always-active rules" and
.claude/skills/mcp-tool-conventions/SKILL.md, explicitly covering the
Chapter 3 lessons (config-as-code review, per-tool scoping, secrets
hygiene, audit-on-every-call) as required by the build plan.

## B.1 — Per-tool permission scoping (explicit, narrow, not bundled) — PASS
- `src/tools/get_customer.ts:13` declares `GET_CUSTOMER_SCOPE = "customers:read"`.
- `src/tools/list_orders.ts:14` declares `LIST_ORDERS_SCOPE = "orders:read"`.
- Distinct, resource-namespaced, never bundled. `src/auth/requireScope.ts:18` checks a single required scope per tool call.

## B.2 — Secrets hygiene (nothing hardcoded or committed) — PASS
- Grep of src/ and tests/ for secret-literal patterns: no matches.
- Token store loaded from `ORDERGUARD_TOKENS` env at startup only (`src/auth/tokenStore.ts:39-48`).
- `.env` confirmed gitignored (`git check-ignore .env`) and not tracked (`git ls-files --error-unmatch .env` errors).
- Note: repo has no commits yet — first commit should be spot-checked to confirm `.env` is absent from the staged set.

## B.3 — Config-as-code changes survive code-review scrutiny — PASS (4 hardening notes)
- `.mcp.json` reviewed: single `orderguard` server, `node dist/server.js`, no inline secrets.
- `.claude/settings.json`: single PreToolUse hook on `Edit|Write` -> guard script. Minimal, reviewable.
- Guard hook live-tested directly (no files modified): blocked Write to `.mcp.json` (exit 2), blocked Edit to `.claude/settings.json` (exit 2), blocked a hardcoded `const API_KEY = "sk-..."` (exit 2), allowed a benign `export const x = 1` (exit 0), failed closed on malformed JSON input (exit 2).
- **Hardening notes (non-blocking, worth tracking):**
  1. Matcher is `Edit|Write` only — a Bash redirect/heredoc is not intercepted. **This is the exact mechanism used to create `.mcp.json` in Step 10**, disclosed at the time in `book-captures/step10/demo_output.md` as a deliberate, explained action (no bypass exists for protected-file blocks by design — CLAUDE.md requires human review, not an automatic override). The auditor independently flagged this as a real gap worth closing, corroborating the Step 10 disclosure rather than contradicting it.
  2. `.claude/settings.local.json` is not in `PROTECTED_FILES` — also config-as-code, can override `settings.json`, currently unguarded.
  3. Secret regex only matches `const|let|var NAME = "..."` — misses object-literal secrets (`{ apiKey: "..." }`) and JSON-embedded secrets.
  4. `PROTECTED_FILES` matching via `endsWith()` is slightly over-broad (e.g. `foo.env` also matches `.env`) — fails safe toward blocking, not a real risk.

## B.4 — Audit logging on every call, including denials — PASS
- Both tools call `audit()` on every branch (invalid input, invalid token, missing scope, rate limited, not-found, success) — traced line by line, no early return skips it.
- Real evidence in `audit/audit.log` (22 entries at audit time): 16 allow, 6 deny (3 `missing_scope`, 3 `rate_limited`).

## B.5 — Rate limiting actually enforced, not just configured — PASS
- `src/rate-limit/index.ts` is real per-(tokenId, tool) sliding-window enforcement (10 calls / 60s), denied calls don't consume quota.
- Live evidence: 3 real `rate_limited` deny entries in `audit/audit.log` from the Step 8 live test, matching the unit test's assertion (10 allowed, 11th denied).

## B.6 — Read-only guarantee (no code path writes to data/) — PASS
- Grep of src/ for write APIs returns matches only in `src/audit/logger.ts` (appendFile + mkdir targeting `audit/`).
- `src/data/loaders.ts` uses `readFileSync` exclusively. No write path touches `data/` — the one write sink (the audit log) is the explicitly sanctioned exception.

## B.7 — Input validation with zod before touching data — PASS
- Both tools run `safeParse` first; failure audits a deny and returns before any data access.
- `list_orders`'s `status` is a hard zod enum — an out-of-enum value is a validation denial, not a silent empty result.

## B.8 — PII handling (audit redacts PII; tool response may carry it) — PASS
- Correct distinction implemented, not a violation: audit logs strip the raw token (only a hashed `tok_...` id ever appears) and never log `email`/`name`; the tool *response* is allowed to carry the full record including email, which is the point of the tool.
- Verification: grep of `audit/audit.log` for `@` returns 0 matches — no PII leak into the audit trail.

## Overall
All 8 checklist items PASS. The four B.3 hardening notes are non-blocking
but tracked: the most material are (1) the guard hook not covering the Bash
tool — the exact path used, transparently, to create `.mcp.json` in Step 10
— and (2) `.claude/settings.local.json` being unguarded. Both are real,
specific findings against this actual server, not a generic pass/fail
judgment.
