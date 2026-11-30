export const DEFAULT_ADMIN_ORDER_LIMIT = 250;
export const MAX_ADMIN_ORDER_LIMIT = 5000;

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
