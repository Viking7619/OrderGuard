// Shared domain types for the simulated OrderGuard dataset.
// These mirror the shape of data/customers.json and data/orders.json exactly
// — this module does not transform the data, only types it.

export const ORDER_STATUSES = [
  "pending",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type CustomerTier = "bronze" | "silver" | "gold" | "platinum";

export interface Customer {
  id: string;
  name: string;
  email: string;
  tier: CustomerTier;
}

export interface OrderItem {
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface Order {
  id: string;
  customerId: string;
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  createdAt: string;
}
