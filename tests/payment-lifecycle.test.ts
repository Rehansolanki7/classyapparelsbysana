import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("checkout dismissal releases a pending reservation without treating a retry failure as cancellation", async () => {
  const [checkout, orders] = await Promise.all([
    readFile(new URL("../app/checkout/checkout-client.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/orders.ts", import.meta.url), "utf8"),
  ]);
  assert.match(checkout, /api\/payments\/cancel/);
  assert.match(checkout, /if \(!paymentResultReceived\)/);
  assert.match(orders, /export async function markPaymentAttemptFailed/);
  assert.doesNotMatch(orders.match(/export async function markPaymentAttemptFailed[\s\S]*?(?=export async function cancelPendingOrderAndRelease)/)?.[0] ?? "", /cancelPendingOrderAndRelease/);
});

test("payment webhooks bind captured amount and currency before inventory finalization", async () => {
  const source = await readFile(new URL("../app/api/payments/webhook/route.ts", import.meta.url), "utf8");
  assert.match(source, /payment\.amount !== order\.totalPaise/);
  assert.match(source, /payment\.currency !== "INR"/);
  assert.match(source, /attemptAutomaticRefund/);
});

test("Razorpay receives an order number and item summary without exposing customer details", async () => {
  const [createOrder, checkout] = await Promise.all([
    readFile(new URL("../app/api/payments/create-order/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/checkout/checkout-client.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(createOrder, /const checkoutDescription = `Order \$\{orderNumber\}/);
  assert.match(createOrder, /order_number: orderNumber/);
  assert.match(createOrder, /items: itemSummary/);
  assert.match(checkout, /description: order\.description/);
  assert.doesNotMatch(createOrder, /notes: \{[^}]*customer/i);
});

test("only a full, matching Razorpay refund can close an order or restore stock", async () => {
  const [webhook, adminOrders] = await Promise.all([
    readFile(new URL("../app/api/payments/webhook/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/admin/orders/route.ts", import.meta.url), "utf8"),
  ]);
  assert.match(webhook, /refund\.amount !== order\.totalPaise/);
  assert.match(webhook, /refund\.currency !== "INR"/);
  assert.match(webhook, /order\.refundId && order\.refundId !== refund\.id/);
  assert.match(adminOrders, /completeRefundOnce\(order\.id, refund\.id/);
});

test("a captured payment is only shown as successful when it can enter fulfilment", async () => {
  const [verify, adminOrders] = await Promise.all([
    readFile(new URL("../app/api/payments/verify/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/admin/orders/route.ts", import.meta.url), "utf8"),
  ]);
  assert.match(verify, /result === "ignored" \|\| result === "missing"/);
  assert.match(verify, /captured_payment_not_fulfillable/);
  assert.match(verify, /order\.status === "refund_pending"/);
  assert.match(adminOrders, /This captured payment cannot enter fulfilment/);
});

test("unpaid checkouts are not customer orders and are scrubbed before short retention", async () => {
  const [account, orders, retention] = await Promise.all([
    readFile(new URL("../app/account/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/orders.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/retention.ts", import.meta.url), "utf8"),
  ]);
  assert.match(account, /eq\(orders\.paymentStatus, "captured"\)/);
  assert.match(account, /eq\(orders\.paymentStatus, "refunded"\)/);
  assert.match(orders, /class CancelledCheckoutConflict/);
  assert.match(orders, /cancelled-\$\{orderId\}@invalid\.local/);
  assert.match(orders, /tx\.delete\(orderItems\)/);
  assert.match(retention, /UNPAID_CHECKOUT_RETENTION_DAYS = 4/);
  assert.match(retention, /cancelPendingOrderAndRelease\(order\.id, false, true\)/);
});

test("refund completion and requested restock share one once-only transaction", async () => {
  const [orders, webhook, adminOrders] = await Promise.all([
    readFile(new URL("../lib/orders.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/payments/webhook/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/admin/orders/route.ts", import.meta.url), "utf8"),
  ]);
  const completion = orders.match(/export async function completeRefundOnce[\s\S]*?(?=export async function releaseExpiredReservations)/)?.[0] ?? "";
  assert.match(completion, /paymentStatus: "refunded"/);
  assert.match(completion, /isNull\(orders\.stockRestoredAt\)/);
  assert.match(completion, /restockRequested/);
  assert.match(completion, /tx\.update\(productVariants\)/);
  assert.match(webhook, /completeRefundOnce\(order\.id, refund\.id\)/);
  assert.match(adminOrders, /order\.status === "refund_pending" \? order\.restockRequested : Boolean\(payload\.restock\)/);
});

test("retention rechecks payment state and eligible status in the delete statement", async () => {
  const retention = await readFile(new URL("../lib/retention.ts", import.meta.url), "utf8");
  const deletion = retention.match(/const deleted = await db\.delete\(orders\)[\s\S]*?\);/)?.[0] ?? "";
  assert.match(deletion, /ne\(orders\.paymentStatus, "captured"\)/);
  assert.match(deletion, /eq\(orders\.status, "pending_payment"\)/);
  assert.match(deletion, /eq\(orders\.legalHold, false\)/);
});

test("customer catalog stock excludes open checkout holds while admin stock stays physical", async () => {
  const [catalog, products] = await Promise.all([
    readFile(new URL("../lib/catalog.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/admin/products/route.ts", import.meta.url), "utf8"),
  ]);
  assert.match(catalog, /availableStock: Math\.max\(0, variant\.stock - variant\.reservedStock\)/);
  assert.match(catalog, /stock: variant\.availableStock/);
  assert.match(products, /stock: productVariants\.stock/);
  assert.match(products, /inventoryChanged/);
  assert.match(products, /const slug = canonicalProductSlug\(name, existing\.slug, existing\.id\)/);
  assert.match(products, /Inventory changed after you opened this product/);
  assert.match(products, /currentVariants\.some\(\(variant\) => variant\.reservedStock > 0\)/);
  assert.match(products, /Set a fresh stock allocation for each new size/);
});
