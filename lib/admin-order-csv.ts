import type { AdminOrder, OrderCursor } from "./admin-order-data";
import { matchesOrderDateRange, matchesOrderFilter, type OrderFilter } from "./admin-order-filters";

const EXPORT_BATCH_SIZE = 250;
const headers = [
  "Order number", "Created at (UTC)", "Order status", "Payment status",
  "Customer name", "Email", "Phone", "Address line 1", "Address line 2", "Formatted address",
  "City", "State", "Postal code", "Country", "Customer note", "Items",
  "Subtotal (INR)", "Coupon code", "Discount (INR)", "Shipping (INR)", "Total (INR)",
  "Courier", "Tracking number", "Tracking URL", "Shipped at (UTC)", "Delivered at (UTC)",
  "Razorpay order ID", "Razorpay payment ID", "Refund ID", "Refund reason", "Admin notification status", "Legal hold", "Customer notification status",
];

function csvCell(value: string | number | null) {
  let text = String(value ?? "");
  if (typeof value === "string" && (/^\s*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text))) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function csvLine(values: Array<string | number | null>) {
  return `${values.map(csvCell).join(",")}\r\n`;
}

function orderLine(order: AdminOrder) {
  return csvLine([
    order.orderNumber, order.createdAt, order.status, order.paymentStatus,
    order.customerName, order.email, order.phone, order.addressLine1, order.addressLine2, order.formattedAddress,
    order.city, order.state, order.postalCode, order.countryCode, order.customerNote,
    order.items.map((item) => `${item.quantity} x ${item.productName} (size ${item.size}) - INR ${(item.unitPricePaise / 100).toFixed(2)} each, INR ${(item.totalPaise / 100).toFixed(2)} total`).join("; "),
    (order.subtotalPaise / 100).toFixed(2), order.couponCode, (order.discountPaise / 100).toFixed(2),
    (order.shippingPaise / 100).toFixed(2), (order.totalPaise / 100).toFixed(2),
    order.courierName, order.trackingNumber, order.trackingUrl, order.shippedAt, order.deliveredAt,
    order.razorpayOrderId, order.razorpayPaymentId, order.refundId, order.refundReason, order.adminNotificationStatus, order.legalHold ? "Yes" : "No", order.customerNotificationStatus,
  ]);
}

export async function buildOrdersCsv(
  getPage: (limit: number, before?: OrderCursor) => Promise<AdminOrder[]>,
  filter?: { orderFilter: OrderFilter; search: string; from?: string; to?: string },
) {
  const chunks = [`\uFEFF${csvLine(headers)}`];
  const search = filter?.search.trim().toLowerCase() ?? "";
  let before: OrderCursor | undefined;
  while (true) {
    const page = await getPage(EXPORT_BATCH_SIZE, before);
    for (const order of page) {
      if (!filter || (matchesOrderFilter(order, filter.orderFilter, search) && matchesOrderDateRange(order.createdAt, filter.from ?? "", filter.to ?? ""))) chunks.push(orderLine(order));
    }
    if (page.length < EXPORT_BATCH_SIZE) break;
    const last = page[page.length - 1];
    before = { createdAt: last.createdAt, id: last.id };
  }
  return chunks.join("");
}
