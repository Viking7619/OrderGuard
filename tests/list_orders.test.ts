import assert from "node:assert/strict";
import { test } from "node:test";
import { runListOrders } from "../src/tools/list_orders.js";
import { makeTempAuditFile, readAuditEntries, TEST_TOKEN_STORE } from "./helpers.js";

test("list_orders: allowed call with status filter returns matching orders and logs an allow entry", async () => {
  const { filePath, cleanup } = await makeTempAuditFile();
  try {
    const result = await runListOrders(
      { token: "test-token-orders-only", status: "cancelled" },
      { tokenStore: TEST_TOKEN_STORE, auditFilePath: filePath },
    );

    assert.equal(result.isError, false);
    const text = (result.content[0] as { type: "text"; text: string }).text;
    const orders = JSON.parse(text) as Array<{ status: string }>;
    assert.ok(orders.length > 0);
    assert.ok(orders.every((order) => order.status === "cancelled"));

    const entries = await readAuditEntries(filePath);
    assert.equal(entries.length, 1);
    const entry = entries[0];
    assert.ok(entry);
    assert.equal(entry.tool, "list_orders");
    assert.equal(entry.status, "allow");
    assert.deepEqual(entry.params, { status: "cancelled" });
    assert.ok(!JSON.stringify(entry).includes("test-token-orders-only"));
    assert.match(entry.callerTokenId, /^tok_[0-9a-f]{12}$/);
  } finally {
    await cleanup();
  }
});

test("list_orders: allowed call with no filter returns all orders", async () => {
  const { filePath, cleanup } = await makeTempAuditFile();
  try {
    const result = await runListOrders(
      { token: "test-token-orders-only" },
      { tokenStore: TEST_TOKEN_STORE, auditFilePath: filePath },
    );

    assert.equal(result.isError, false);
    const text = (result.content[0] as { type: "text"; text: string }).text;
    const orders = JSON.parse(text) as unknown[];
    assert.equal(orders.length, 46);
  } finally {
    await cleanup();
  }
});

test("list_orders: wrong-scope token is denied and logs a deny entry with reason missing_scope", async () => {
  const { filePath, cleanup } = await makeTempAuditFile();
  try {
    // Valid token, but only granted customers:read — a genuine wrong-scope denial.
    const result = await runListOrders(
      { token: "test-token-customers-only", status: "pending" },
      { tokenStore: TEST_TOKEN_STORE, auditFilePath: filePath },
    );

    assert.equal(result.isError, true);

    const entries = await readAuditEntries(filePath);
    assert.equal(entries.length, 1);
    const entry = entries[0];
    assert.ok(entry);
    assert.equal(entry.tool, "list_orders");
    assert.equal(entry.status, "deny");
    assert.equal(entry.reason, "missing_scope");
    assert.ok(!JSON.stringify(entry).includes("test-token-customers-only"));
  } finally {
    await cleanup();
  }
});

test("list_orders: invalid status enum value is denied and logs a deny entry (F7)", async () => {
  const { filePath, cleanup } = await makeTempAuditFile();
  try {
    const result = await runListOrders(
      { token: "test-token-orders-only", status: "not-a-real-status" },
      { tokenStore: TEST_TOKEN_STORE, auditFilePath: filePath },
    );

    assert.equal(result.isError, true);

    const entries = await readAuditEntries(filePath);
    assert.equal(entries.length, 1);
    const entry = entries[0];
    assert.ok(entry);
    assert.equal(entry.status, "deny");
    assert.match(entry.reason ?? "", /^invalid_input/);
  } finally {
    await cleanup();
  }
});
