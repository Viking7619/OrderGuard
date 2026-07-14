# Step 8 — Rate limiting (planner -> server-builder -> code-reviewer -> live proof)

## 1. Planner

Confirmed the tool-side wiring for rate limiting already existed from feature
1 (get_customer.ts / list_orders.ts already call `checkRateLimit` after the
scope check, expecting `{ok:true}` or `{ok:false, reason:"rate_limited"}`).
Proposed: N = 10 calls/minute per (token, tool), sliding 60s window,
in-memory `Map` (correct for a single-process stdio demo server — flagged
and confirmed as not requiring a `data/` write), denied calls don't consume
quota. Flagged a test-isolation seam (`resetRateLimiterForTests()`) since
the limiter is a module-level Map, not injected via deps like the token
store / audit path.

## 2. server-builder

**Modified:** `src/rate-limit/index.ts` — replaced the no-op stub with real
per-(token,tool) sliding-window enforcement (`RATE_LIMIT_MAX_CALLS = 10`,
`RATE_LIMIT_WINDOW_MS = 60_000`), plus a test-only `resetRateLimiterForTests()`.
**Created:** `tests/rate_limit.test.ts`.
**Untouched (confirmed):** `src/tools/get_customer.ts`, `src/tools/list_orders.ts`
— the checkRateLimit call and its deny-audit branch already existed from
feature 1 and needed no contract change.

```
npm run build   -> clean, no errors
npm test        -> tests 9, pass 9, fail 0
  (previous 8 + "rate limit: allows up to RATE_LIMIT_MAX_CALLS calls, then denies the next one")
```

## 3. code-reviewer

**Verdict: READY.** Independently re-ran build/tests. Verified in the code
itself (not just the test): threshold enforcement is exact (10 allowed, 11th
denied), a denied call does not append a timestamp so it doesn't consume
quota, the deny audit entry carries `status:"deny"`, `reason:"rate_limited"`,
a hashed `callerTokenId` (never the raw token), no write path touches
`data/`, no secret introduced, `.mcp.json`/`.claude/settings.json` untouched.
One non-blocking robustness note (test lacks an `afterEach` reset, works
today only because it happens to run last) — flagged as a follow-up, not a
blocker.

## 4. Live proof — real MCP client vs. the real compiled server, limit actually tripped

Rebuilt (`npm run build`), then ran `live_rate_limit_test.mjs` (this folder)
against a fresh server process — a real `@modelcontextprotocol/sdk` Client
over `StdioClientTransport`, calling `list_orders` 13 times in a row with a
single `orders:read`-scoped token (env-injected, not hardcoded — the guard
hook's rule from steps 4 and 7 applied here too).

**Actual output:**
```
call #1: isError=false -> OK (6 orders returned)
call #2: isError=false -> OK (6 orders returned)
call #3: isError=false -> OK (6 orders returned)
call #4: isError=false -> OK (6 orders returned)
call #5: isError=false -> OK (6 orders returned)
call #6: isError=false -> OK (6 orders returned)
call #7: isError=false -> OK (6 orders returned)
call #8: isError=false -> OK (6 orders returned)
call #9: isError=false -> OK (6 orders returned)
call #10: isError=false -> OK (6 orders returned)
call #11: isError=true -> Rate limit exceeded.
call #12: isError=true -> Rate limit exceeded.
call #13: isError=true -> Rate limit exceeded.
```

The limit tripped exactly at call #11, matching `RATE_LIMIT_MAX_CALLS = 10`.

**Real audit log entries for this run (tail of `audit/audit.log`):**
```json
{"timestamp":"2026-07-13T20:53:31.979Z","tool":"list_orders","callerTokenId":"tok_7acda81ccb83","params":{"status":"pending"},"status":"allow","result":{"count":6}}
... (9 more identical "allow" entries) ...
{"timestamp":"2026-07-13T20:53:31.999Z","tool":"list_orders","callerTokenId":"tok_7acda81ccb83","params":{"status":"pending"},"status":"deny","reason":"rate_limited"}
{"timestamp":"2026-07-13T20:53:32.000Z","tool":"list_orders","callerTokenId":"tok_7acda81ccb83","params":{"status":"pending"},"status":"deny","reason":"rate_limited"}
{"timestamp":"2026-07-13T20:53:32.001Z","tool":"list_orders","callerTokenId":"tok_7acda81ccb83","params":{"status":"pending"},"status":"deny","reason":"rate_limited"}
```
10 real "allow" entries followed by 3 real "deny"/"rate_limited" entries —
exactly matching the client-side call sequence above. No raw token appears
in any entry; `callerTokenId` is the same hashed id (`tok_7acda81ccb83`)
across all 13 calls, confirming per-token bucketing.
