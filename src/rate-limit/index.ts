// Rate limiting: real enforcement.
//
// Per-(callerTokenId, tool) sliding-window limiter. Each key tracks the
// timestamps (ms since epoch) of its recent *allowed* calls in a
// module-level in-memory Map. On every check, timestamps older than
// RATE_LIMIT_WINDOW_MS are pruned; if RATE_LIMIT_MAX_CALLS or more remain,
// the call is denied with reason "rate_limited" and — per the "denied calls
// don't consume quota" rule — no new timestamp is recorded. Otherwise the
// call is allowed and the current timestamp is recorded.
//
// This state is in-memory and per-process: it resets on restart and is not
// shared across multiple server instances. That's an accepted limitation
// for this simulated single-process server.

export interface RateLimitAllow {
  ok: true;
}

export interface RateLimitDeny {
  ok: false;
  reason: "rate_limited";
}

export type RateLimitResult = RateLimitAllow | RateLimitDeny;

export const RATE_LIMIT_MAX_CALLS = 10;
export const RATE_LIMIT_WINDOW_MS = 60_000;

/** Key: `${callerTokenId}::${tool}` -> timestamps (ms) of recent allowed calls. */
const callHistory = new Map<string, number[]>();

function keyFor(callerTokenId: string, tool: string): string {
  return `${callerTokenId}::${tool}`;
}

export function checkRateLimit(callerTokenId: string, tool: string): RateLimitResult {
  const key = keyFor(callerTokenId, tool);
  const now = Date.now();
  const existing = callHistory.get(key) ?? [];
  const recent = existing.filter((timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS);

  if (recent.length >= RATE_LIMIT_MAX_CALLS) {
    // Denied calls don't consume quota — persist the pruned (but not
    // appended) history so future checks don't keep re-pruning stale entries.
    callHistory.set(key, recent);
    return { ok: false, reason: "rate_limited" };
  }

  recent.push(now);
  callHistory.set(key, recent);
  return { ok: true };
}

/**
 * Test-only: clears all recorded rate-limit state. Not for production use —
 * exported solely so tests can start each scenario from a clean window
 * instead of being coupled to real wall-clock timing or process restarts.
 */
export function resetRateLimiterForTests(): void {
  callHistory.clear();
}
