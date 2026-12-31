import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { buildOrdersCsv } from "../lib/admin-order-csv";
import type { AdminOrder, OrderCursor } from "../lib/admin-order-data";
import { matchesOrderFilter, parseAdminOrderLimit } from "../lib/admin-order-filters";
import { POST as exportOrders } from "../app/api/admin/orders/export/route";
import { GET as getOrders } from "../app/api/admin/orders/route";

function order(overrides: Partial<AdminOrder> = {}): AdminOrder {
  return {
    id: "order-1", orderNumber: "CAS123", status: "delivered", paymentStatus: "captured",
    customerName: "Sana", email: "customer@example.test", phone: "1234567890",
    addressLine1: "First street", addressLine2: "", customerNote: "", city: "Mumbai",
    state: "Maharashtra", countryCode: "IN", postalCode: "400001", formattedAddress: "",
    deliveryPlaceId: "", deliveryLatitude: null, deliveryLongitude: null,
    subtotalPaise: 100000, shippingPaise: 5000, totalPaise: 105000,
    couponCode: null, discountPaise: 0, razorpayOrderId: null, razorpayPaymentId: null,
    razorpaySignature: null, refundId: null, refundReason: null, restockRequested: false,
    stockRestoredAt: null, legalHold: false, courierName: "", trackingNumber: "", trackingUrl: "",
    shippedAt: null, deliveredAt: null, adminNotificationStatus: "sent", customerNotificationStatus: null, adminNotifiedAt: null,
    expiresAt: null, createdAt: "2026-01-01 10:00:00", updatedAt: "2026-01-01 10:00:00",
    items: [{ productName: "Blue dress", size: "M", quantity: 1, unitPricePaise: 100000, totalPaise: 100000 }],
    ...overrides,
  };
}

test("admin fulfilment view includes paid-order delivery details and keeps payment review separate", async () => {
  const [page, dashboard] = await Promise.all([
    readFile(new URL("../app/admin/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/admin/admin-dashboard.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(page, /orderItems/);
  assert.match(page, /inArray\(orderItems\.orderId/);
  assert.match(dashboard, /isFulfillableOrder/);
  assert.match(dashboard, /Payment review/);
  assert.match(dashboard, /Copy delivery details/);
  assert.match(dashboard, /WhatsApp customer/);
  assert.match(dashboard, /Pack these items/);
  assert.match(dashboard, /Cancel & refund order/);
  assert.match(dashboard, /Mark shipped/);
  assert.match(dashboard, /This payment attempt cannot enter packing or shipping/);
});

test("cancel and refund is only offered and accepted before an order ships", async () => {
  const [dashboard, route] = await Promise.all([
    readFile(new URL("../app/admin/admin-dashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/admin/orders/route.ts", import.meta.url), "utf8"),
  ]);
  assert.match(dashboard, /\(order\.status === "paid" \|\| order\.status === "processing"\) && <button[^\n]*Cancel & refund order<\/button>/);
  assert.match(route, /\["paid", "processing", "refund_pending"\]\.includes\(order\.status\)/);
});

test("order limits accept whole numbers within the supported range", () => {
  assert.equal(parseAdminOrderLimit("1"), 1);
  assert.equal(parseAdminOrderLimit("5000"), 5000);
  for (const invalid of ["", "0", "5001", "-1", "2.5", "1e2", " 250", "99999999999999999999"]) {
    assert.equal(parseAdminOrderLimit(invalid), null);
  }
});

test("order filtering matches fulfilment status and searches item names", () => {
  const delivered = order();
  assert.equal(matchesOrderFilter(delivered, "delivered", "blue"), true);
  assert.equal(matchesOrderFilter(delivered, "all_active", ""), false);
  assert.equal(matchesOrderFilter(delivered, "delivered", "red"), false);
  assert.equal(matchesOrderFilter(order({ status: "paid" }), "to_pack", ""), true);
  assert.equal(matchesOrderFilter(order({ status: "refunded", paymentStatus: "refunded" }), "payment_review", ""), true);
});

test("CSV export includes older batches and filters across all stored orders", async () => {
  const firstPage = Array.from({ length: 250 }, (_, index) => order({ id: `id-${index}`, orderNumber: `NEW-${index}`, status: "paid" }));
  const oldOrder = order({ id: "old", orderNumber: "OLD-ORDER" });
  const calls: Array<OrderCursor | undefined> = [];
  const getPage = async (limit: number, before?: OrderCursor) => {
    assert.equal(limit, 250);
    calls.push(before);
    return before ? [oldOrder] : firstPage;
  };

  const all = await buildOrdersCsv(getPage);
  assert.match(all, /NEW-0/);
  assert.match(all, /OLD-ORDER/);
  assert.equal(all.trimEnd().split("\r\n").length, 252);
  assert.deepEqual(calls[1], { id: firstPage[249].id, createdAt: firstPage[249].createdAt });

  const filtered = await buildOrdersCsv(getPage, { orderFilter: "delivered", search: " BLUE " });
  assert.match(filtered, /OLD-ORDER/);
  assert.doesNotMatch(filtered, /NEW-0/);
});

test("CSV export escapes spreadsheet formulas, quotes and newlines", async () => {
  const csv = await buildOrdersCsv(async () => [order({
    customerName: '=HYPERLINK("https://example.test")',
    phone: "+911234567890",
    customerNote: 'Hello, "Sana"\nSecond line',
  })]);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.match(csv, /"'=HYPERLINK\(""https:\/\/example\.test""\)"/);
  assert.match(csv, /"'\+911234567890"/);
  assert.match(csv, /"Hello, ""Sana""\nSecond line"/);
  assert.match(csv, /"1000\.00","","0\.00","50\.00","1050\.00"/);
});

test("CSV export includes complete order details and prices for multiple products in one row", async () => {
  const csv = await buildOrdersCsv(async () => [order({
    customerName: "Test customer",
    phone: "9876543210",
    email: "customer@example.test",
    addressLine1: "12 Example Street",
    addressLine2: "Floor 2",
    formattedAddress: "12 Example Street, Mumbai",
    customerNote: "Please call",
    couponCode: "SAVE10",
    subtotalPaise: 171000,
    discountPaise: 10000,
    shippingPaise: 5000,
    totalPaise: 166000,
    courierName: "Example courier",
    trackingNumber: "TRACK123",
    trackingUrl: "https://example.test/track",
    razorpayOrderId: "order_test",
    razorpayPaymentId: "pay_test",
    legalHold: true,
    customerNotificationStatus: "failed",
    items: [
      { productName: "Blue dress", size: "M", quantity: 1, unitPricePaise: 100000, totalPaise: 100000 },
      { productName: 'Silk, "Rose"', size: "L", quantity: 2, unitPricePaise: 35500, totalPaise: 71000 },
    ],
  })]);
  const rows = csv.slice(1).trimEnd().split("\r\n");
  assert.equal(rows.length, 2);
  const cells = (row: string) => Array.from(row.matchAll(/(?:^|,)"((?:""|[^"])*)"/g), (match) => match[1].replace(/""/g, '"'));
  const headers = cells(rows[0]);
  const values = cells(rows[1]);
  assert.equal(values.length, headers.length);
  const record = Object.fromEntries(headers.map((header, index) => [header, values[index]]));
  assert.equal(record["Order number"], "CAS123");
  assert.equal(record["Order status"], "delivered");
  assert.equal(record["Payment status"], "captured");
  assert.equal(record["Customer name"], "Test customer");
  assert.equal(record["Phone"], "9876543210");
  assert.equal(record["Email"], "customer@example.test");
  assert.equal(record["Address line 1"], "12 Example Street");
  assert.equal(record["Address line 2"], "Floor 2");
  assert.equal(record["Formatted address"], "12 Example Street, Mumbai");
  assert.equal(record["City"], "Mumbai");
  assert.equal(record["State"], "Maharashtra");
  assert.equal(record["Postal code"], "400001");
  assert.equal(record["Country"], "IN");
  assert.equal(record["Customer note"], "Please call");
  assert.equal(record["Items"], '1 x Blue dress (size M) - INR 1000.00 each, INR 1000.00 total; 2 x Silk, "Rose" (size L) - INR 355.00 each, INR 710.00 total');
  assert.equal(record["Subtotal (INR)"], "1710.00");
  assert.equal(record["Coupon code"], "SAVE10");
  assert.equal(record["Discount (INR)"], "100.00");
  assert.equal(record["Shipping (INR)"], "50.00");
  assert.equal(record["Total (INR)"], "1660.00");
  assert.equal(record["Courier"], "Example courier");
  assert.equal(record["Tracking number"], "TRACK123");
  assert.equal(record["Tracking URL"], "https://example.test/track");
  assert.equal(record["Razorpay order ID"], "order_test");
  assert.equal(record["Razorpay payment ID"], "pay_test");
  assert.equal(record["Admin notification status"], "sent");
  assert.equal(record["Customer notification status"], "failed");
  assert.equal(record["Legal hold"], "Yes");
});

test("CSV export keeps orders with no remaining items", async () => {
  const csv = await buildOrdersCsv(async () => [order({ items: [] })]);
  assert.equal(csv.trimEnd().split("\r\n").length, 2);
  assert.match(csv, /"CAS123"/);
});

test("CSV export fails instead of returning a partial download when a batch fails", async () => {
  const firstPage = Array.from({ length: 250 }, (_, index) => order({ id: `id-${index}` }));
  await assert.rejects(buildOrdersCsv(async (_limit, before) => {
    if (before) throw new Error("database unavailable");
    return firstPage;
  }), /database unavailable/);
});

test("order listing and CSV export reject unauthenticated requests", async () => {
  const listing = await getOrders(new Request("http://localhost/api/admin/orders?limit=5000"));
  const exporting = await exportOrders(new Request("http://localhost/api/admin/orders/export", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ scope: "all" }),
  }));
  assert.equal(listing.status, 403);
  assert.equal(exporting.status, 403);
});
