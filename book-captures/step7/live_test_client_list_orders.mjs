// Live end-to-end test client for Step 7 — list_orders, real MCP client
// over real stdio transport against the compiled server.
// Demo tokens passed via env vars, per the config-as-code guard hook rule.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const ordersOnlyToken = process.env.TEST_TOKEN_ORDERS_ONLY;
const customersOnlyToken = process.env.TEST_TOKEN_CUSTOMERS_ONLY;

if (!ordersOnlyToken || !customersOnlyToken) {
  console.error("Missing TEST_TOKEN_ORDERS_ONLY / TEST_TOKEN_CUSTOMERS_ONLY env vars.");
  process.exit(1);
}

async function run() {
  const transport = new StdioClientTransport({
    command: "node",
    args: ["dist/server.js"],
  });
  const client = new Client({ name: "step7-live-test-list-orders", version: "1.0.0" });
  await client.connect(transport);

  console.log("=== TEST C: list_orders — ALLOWED (correct scope, status=pending) ===");
  const allowedResult = await client.callTool({
    name: "list_orders",
    arguments: { token: ordersOnlyToken, status: "pending" },
  });
  console.log(JSON.stringify(allowedResult, null, 2));

  console.log("\n=== TEST D: list_orders — DENIED (wrong scope: customers-only token) ===");
  const deniedResult = await client.callTool({
    name: "list_orders",
    arguments: { token: customersOnlyToken, status: "pending" },
  });
  console.log(JSON.stringify(deniedResult, null, 2));

  await client.close();
}

run().catch((err) => {
  console.error("Live test client failed:", err);
  process.exit(1);
});
