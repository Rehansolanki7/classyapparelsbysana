import { activityDayInIndia } from "./admin-activity";

export const DEFAULT_ADMIN_ORDER_LIMIT = 250;
export const MAX_ADMIN_ORDER_LIMIT = 5000;
export const ADMIN_ORDER_PAGE_SIZE = 50;

export const ORDER_FILTERS = ["to_pack", "processing", "shipped", "delivered", "all_active", "payment_review"] as const;
export type OrderFilter = typeof ORDER_FILTERS[number];

type SearchableOrder = {
  orderNumber: string;
  status: string;
  paymentStatus: string;
  customerName: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  postalCode: string;
  items: Array<{ productName: string }>;
};

const ORDER_DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day as YYYY-MM-DD (rejects 2026-02-30). */
export function isOrderDay(value: string) {
  if (!ORDER_DAY_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

/** Empty side = open-ended. Returns null for a malformed or reversed range. */
export function parseOrderDateRange(from: string, to: string) {
  if ((from && !isOrderDay(from)) || (to && !isOrderDay(to)) || (from && to && from > to)) return null;
  return { from, to };
}

/** Orders are compared by their India (IST) calendar day, the same day the admin sees. */
export function matchesOrderDateRange(createdAt: string, from: string, to: string) {
  if (!from && !to) return true;
  const day = activityDayInIndia(createdAt);
  return day !== "" && (!from || day >= from) && (!to || day <= to);
}

export function parseAdminOrderLimit(value: string) {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const limit = Number(value);
  return Number.isSafeInteger(limit) && limit <= MAX_ADMIN_ORDER_LIMIT ? limit : null;
}

export function isOrderFilter(value: string): value is OrderFilter {
  return ORDER_FILTERS.some((filter) => filter === value);
}

export function isFulfillableOrder(order: Pick<SearchableOrder, "paymentStatus" | "status">) {
  return order.paymentStatus === "captured" && ["paid", "processing", "shipped", "delivered"].includes(order.status);
}

export function matchesOrderFilter(order: SearchableOrder, filter: OrderFilter, normalizedSearch: string) {
  const matchesFilter = filter === "all_active" ? isFulfillableOrder(order) && order.status !== "delivered"
    : filter === "payment_review" ? !isFulfillableOrder(order)
      : filter === "to_pack" ? isFulfillableOrder(order) && order.status === "paid"
        : isFulfillableOrder(order) && order.status === filter;
  if (!matchesFilter) return false;
  if (!normalizedSearch) return true;
  return [order.orderNumber, order.customerName, order.phone, order.email, order.city, order.state, order.postalCode, ...order.items.map((item) => item.productName)].join(" ").toLowerCase().includes(normalizedSearch);
}
