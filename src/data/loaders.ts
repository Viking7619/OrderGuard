// Read-only data access for OrderGuard. This module is the *only* place
// data/customers.json and data/orders.json are read from — no tool touches
// the filesystem under data/ directly, and nothing in this file ever writes.

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Customer, Order, OrderStatus } from "./types.js";

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
// This module lives at src/data (dev, via tsx) or dist/data (built) — both
// are exactly two levels below the project root, so the relative path to
// data/ is the same in either case.
const DATA_DIR = path.resolve(moduleDir, "../../data");

let customersCache: readonly Customer[] | undefined;
let ordersCache: readonly Order[] | undefined;

function readJsonFile<T>(fileName: string): T {
  const filePath = path.join(DATA_DIR, fileName);
  const raw = readFileSync(filePath, "utf-8");
  return JSON.parse(raw) as T;
}

export function loadCustomers(): readonly Customer[] {
  if (!customersCache) {
    customersCache = readJsonFile<Customer[]>("customers.json");
  }
  return customersCache;
}

export function loadOrders(): readonly Order[] {
  if (!ordersCache) {
    ordersCache = readJsonFile<Order[]>("orders.json");
  }
  return ordersCache;
}

export function findCustomerById(id: string): Customer | undefined {
  return loadCustomers().find((customer) => customer.id === id);
}

export function findOrders(status?: OrderStatus): Order[] {
  const all = loadOrders();
  if (!status) {
    return [...all];
  }
  return all.filter((order) => order.status === status);
}
