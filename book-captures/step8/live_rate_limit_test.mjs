// Live end-to-end rate-limit test for Step 8 — real MCP client, real stdio
// transport, spawning the actual compiled server (dist/server.js). Calls
// list_orders enough times in a row to genuinely trip the per-(token,tool)
// limit (RATE_LIMIT_MAX_CALLS = 10 per 60s), not simulated.
//
// Token passed in via env var, per the config-as-code guard hook rule
// against hardcoded constant secrets.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const ordersToken = process.env.TEST_TOKEN_ORDERS_ONLY;

if (!ordersToken) {
  console.error("Missing TEST_TOKEN_ORDERS_ONLY env var.");
  process.exit(1);
}

async function run() {
  const transport = new StdioClientTransport({
    command: "node",
    args: ["dist/server.js"],
  });
  const client = new Client({ name: "step8-live-rate-limit-test", version: "1.0.0" });
  await client.connect(transport);

  // This process is a fresh server instance, so the in-memory rate-limit
  // Map starts empty — call list_orders 13 times in a row with the same
  // token to genuinely exceed RATE_LIMIT_MAX_CALLS (10).
  for (let i = 1; i <= 13; i++) {
    const result = await client.callTool({
      name: "list_orders",
      arguments: { token: ordersToken, status: "pending" },
    });
    const text = result.content?.[0]?.type === "text" ? result.content[0].text : "";
    const summary = result.isError
      ? text
      : `OK (${JSON.parse(text).length} orders returned)`;
    console.log(`call #${i}: isError=${result.isError} -> ${summary}`);
  }

  await client.close();
}

run().catch((err) => {
  console.error("Live rate-limit test failed:", err);
  process.exit(1);
});
