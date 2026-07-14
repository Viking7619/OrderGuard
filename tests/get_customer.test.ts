import assert from "node:assert/strict";
import { test } from "node:test";
import { runGetCustomer } from "../src/tools/get_customer.js";
import { makeTempAuditFile, readAuditEntries, TEST_TOKEN_STORE } from "./helpers.js";

test("get_customer: allowed call returns the customer and logs an allow entry with email redacted", async () => {
  const { filePath, cleanup } = await makeTempAuditFile();
  try {
    const result = await runGetCustomer(
      { token: "test-token-customers-only", id: "cust_001" },
      { tokenStore: TEST_TOKEN_STORE, auditFilePath: filePath },
    );

    assert.equal(result.isError, false);
    const text = (result.content[0] as { type: "text"; text: string }).text;
    const customer = JSON.parse(text) as { id: string; email: string };
    assert.equal(customer.id, "cust_001");
    assert.equal(customer.email, "ava.thompson@example.com");

    const entries = await readAuditEntries(filePath);
    assert.equal(entries.length, 1);
    const entry = entries[0];
    assert.ok(entry);
    assert.equal(entry.tool, "get_customer");
    assert.equal(entry.status, "allow");
    assert.deepEqual(entry.params, { id: "cust_001" });
    // The raw token must never be logged.
    assert.ok(!JSON.stringify(entry).includes("test-token-customers-only"));
    // PII redaction (F4): email must never appear anywhere in the audit entry.
    assert.ok(!JSON.stringify(entry).includes("ava.thompson@example.com"));
    assert.match(entry.callerTokenId, /^tok_[0-9a-f]{12}$/);
  } finally {
    await cleanup();
  }
});

test("get_customer: wrong-scope token is denied and logs a deny entry with reason missing_scope", async () => {
  const { filePath, cleanup } = await makeTempAuditFile();
  try {
    // Valid token, but only granted orders:read — a genuine wrong-scope denial.
    const result = await runGetCustomer(
      { token: "test-token-orders-only", id: "cust_001" },
      { tokenStore: TEST_TOKEN_STORE, auditFilePath: filePath },
    );

    assert.equal(result.isError, true);

    const entries = await readAuditEntries(filePath);
    assert.equal(entries.length, 1);
    const entry = entries[0];
    assert.ok(entry);
    assert.equal(entry.tool, "get_customer");
    assert.equal(entry.status, "deny");
    assert.equal(entry.reason, "missing_scope");
    assert.deepEqual(entry.params, { id: "cust_001" });
    assert.ok(!JSON.stringify(entry).includes("test-token-orders-only"));
  } finally {
    await cleanup();
  }
});

test("get_customer: unknown token is denied and logs a deny entry with reason invalid_token", async () => {
  const { filePath, cleanup } = await makeTempAuditFile();
  try {
    const result = await runGetCustomer(
      { token: "not-a-real-token", id: "cust_001" },
      { tokenStore: TEST_TOKEN_STORE, auditFilePath: filePath },
    );

    assert.equal(result.isError, true);

    const entries = await readAuditEntries(filePath);
    assert.equal(entries.length, 1);
    const entry = entries[0];
    assert.ok(entry);
    assert.equal(entry.status, "deny");
    assert.equal(entry.reason, "invalid_token");
  } finally {
    await cleanup();
  }
});

test("get_customer: invalid input (missing id) is denied and logs a deny entry", async () => {
  const { filePath, cleanup } = await makeTempAuditFile();
  try {
    const result = await runGetCustomer(
      { token: "test-token-customers-only" },
      { tokenStore: TEST_TOKEN_STORE, auditFilePath: filePath },
    );

    assert.equal(result.isError, true);

    const entries = await readAuditEntries(filePath);
    assert.equal(entries.length, 1);
    const entry = entries[0];
    assert.ok(entry);
    assert.equal(entry.status, "deny");
    assert.match(entry.reason ?? "", /^invalid_input/);
    assert.ok(!JSON.stringify(entry).includes("test-token-customers-only"));
  } finally {
    await cleanup();
  }
});
