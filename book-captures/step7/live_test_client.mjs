// Live end-to-end test client for Step 7 — real MCP client, real stdio
// transport, spawning the actual compiled server (dist/server.js).
// Not a simulation: this drives the live process exactly as MCP Inspector
// or a real Claude Code session would.
//
// Demo tokens are passed in via env vars (TEST_TOKEN_CUSTOMERS_ONLY,
// TEST_TOKEN_ORDERS_ONLY) rather than hardcoded here, consistent with the
// config-as-code guard hook's rule against constant-assigned secrets.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const customersOnlyToken = process.env.TEST_TOKEN_CUSTOMERS_ONLY;
const ordersOnlyToken = process.env.TEST_TOKEN_ORDERS_ONLY;

if (!customersOnlyToken || !ordersOnlyToken) {
  console.error("Missing TEST_TOKEN_CUSTOMERS_ONLY / TEST_TOKEN_ORDERS_ONLY env vars.");
  process.exit(1);
}

async function run() {
  const transport = new StdioClientTransport({
    command: "node",
    args: ["dist/server.js"],
  });
  const client = new Client({ name: "step7-live-test", version: "1.0.0" });
  await client.connect(transport);

  console.log("=== TEST A: get_customer — ALLOWED (correct scope, valid token) ===");
  const allowedResult = await client.callTool({
    name: "get_customer",
    arguments: { token: customersOnlyToken, id: "cust_001" },
  });
  console.log(JSON.stringify(allowedResult, null, 2));

  console.log("\n=== TEST B: get_customer — DENIED (wrong scope: orders-only token) ===");
  const deniedResult = await client.callTool({
    name: "get_customer",
    arguments: { token: ordersOnlyToken, id: "cust_001" },
  });
  console.log(JSON.stringify(deniedResult, null, 2));

  await client.close();
}

run().catch((err) => {
  console.error("Live test client failed:", err);
  process.exit(1);
});
