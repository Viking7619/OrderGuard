import assert from "node:assert/strict";
import { test } from "node:test";
import { runListOrders } from "../src/tools/list_orders.js";
import { RATE_LIMIT_MAX_CALLS, resetRateLimiterForTests } from "../src/rate-limit/index.js";
import { makeTempAuditFile, readAuditEntries, TEST_TOKEN_STORE } from "./helpers.js";

test("rate limit: allows up to RATE_LIMIT_MAX_CALLS calls, then denies the next one", async () => {
  resetRateLimiterForTests();
  const { filePath, cleanup } = await makeTempAuditFile();
  try {
    for (let i = 0; i < RATE_LIMIT_MAX_CALLS; i++) {
      const result = await runListOrders(
        { token: "test-token-orders-only" },
        { tokenStore: TEST_TOKEN_STORE, auditFilePath: filePath },
      );
      assert.equal(result.isError, false, `call ${i + 1} should be allowed`);
    }

    const deniedResult = await runListOrders(
      { token: "test-token-orders-only" },
      { tokenStore: TEST_TOKEN_STORE, auditFilePath: filePath },
    );

    assert.equal(deniedResult.isError, true);
    const deniedText = (deniedResult.content[0] as { type: "text"; text: string }).text;
    assert.match(deniedText, /rate limit/i);

    const entries = await readAuditEntries(filePath);
    assert.equal(entries.length, RATE_LIMIT_MAX_CALLS + 1);
    const lastEntry = entries[entries.length - 1];
    assert.ok(lastEntry);
    assert.equal(lastEntry.status, "deny");
    assert.equal(lastEntry.reason, "rate_limited");
    assert.match(lastEntry.callerTokenId, /^tok_[0-9a-f]{12}$/);
    assert.ok(!JSON.stringify(lastEntry).includes("test-token-orders-only"));
  } finally {
    await cleanup();
  }
});
