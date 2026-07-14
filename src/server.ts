#!/usr/bin/env node
// OrderGuard MCP server entrypoint. Stdio transport (F1) — the bearer token
// travels as an explicit `token` argument on each tool call, not an HTTP
// header, since stdio has no header channel. See book-captures/step6/plan.md.

import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadTokenStoreFromEnv } from "./auth/tokenStore.js";
import { GET_CUSTOMER_TOOL_NAME, getCustomerInputShape, runGetCustomer } from "./tools/get_customer.js";
import { LIST_ORDERS_TOOL_NAME, listOrdersInputShape, runListOrders } from "./tools/list_orders.js";

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
// src/server.ts (dev, via tsx) and dist/server.js (built) are both one
// level below the project root, so this resolves to <project root>/.env
// either way.
const envFilePath = path.resolve(moduleDir, "../.env");

if (existsSync(envFilePath)) {
  // Local dev/testing only (F2): loads ORDERGUARD_TOKENS et al. from a
  // gitignored .env file. In real deployments the env is injected directly
  // and no .env file exists, so this is a no-op there.
  process.loadEnvFile(envFilePath);
}

const tokenStore = loadTokenStoreFromEnv();

const server = new McpServer({
  name: "orderguard",
  version: "1.0.0",
});

server.registerTool(
  GET_CUSTOMER_TOOL_NAME,
  {
    title: "Get customer",
    description:
      'Look up a single customer by id. Read-only. Requires the "customers:read" scope, passed via the `token` argument.',
    inputSchema: getCustomerInputShape,
  },
  async (args) => runGetCustomer(args, { tokenStore }),
);

server.registerTool(
  LIST_ORDERS_TOOL_NAME,
  {
    title: "List orders",
    description:
      'List all orders, optionally filtered by status. Read-only. Requires the "orders:read" scope, passed via the `token` argument.',
    inputSchema: listOrdersInputShape,
  },
  async (args) => runListOrders(args, { tokenStore }),
);

const transport = new StdioServerTransport();
await server.connect(transport);
