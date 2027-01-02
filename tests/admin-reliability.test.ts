import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
const source = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("admin keeps failures visible, refreshes known orders and scopes uploads to their product", async () => {
  const dashboard = await source("app/admin/admin-dashboard.tsx");
  assert.match(dashboard, /current\?\.id === targetId/);
  assert.match(dashboard, /if \(active && Array.isArray\(result.orders\)\) setOrders\(result.orders\)/);
  assert.match(dashboard, /showNewProduct\(result.productId\)/);
  assert.match(dashboard, /unavailable.includes\("Orders"\)/);
  for (const file of ["app/admin/page.tsx", "app/api/admin/imports/route.ts"]) {
    assert.match(await source(file), /eq\(instagramImports.status, "pending"\)[^;]+orderBy\(desc\(instagramImports.id\)\).limit\(101\)/);
  }
});

test("restock requests can be renewed and customer mail is tracked separately", async () => {
  assert.match(await source("app/api/restock/route.ts"), /onDuplicateKeyUpdate\(\{ set: \{ notifiedAt: null/);
  assert.match(await source("scripts/migrate-hostinger.ts"), /0015_customer_notification", "0016_customer_notification_pending"/);
  assert.match(await source("drizzle-hostinger/0016_customer_notification_pending.sql"), /NULL DEFAULT 'pending'/);
  assert.match(await source("lib/order-notifications.ts"), /Promise.allSettled\(\[notify\("admin"\), notify\("customer"\)\]/);
});

test("draft refresh and order history preserve known results on partial failures", async () => {
  const dashboard = await source("app/admin/admin-dashboard.tsx");
  assert.match(dashboard, /async function showNewProduct[\s\S]*?await fetch\("\/api\/admin\/products"[\s\S]*?catch \{\s+setNotice\("Draft saved\. Refresh/);
  const page = await source("app/admin/page.tsx");
  assert.match(page, /unavailable.includes\("Order items"\) \? "Could not load order items" : "No product snapshot available"/);
  assert.doesNotMatch(page, /this unpaid checkout was scrubbed/);
});

test("renewal locks inventory and rejects an in-stock size before modifying a subscription", async () => {
  const route = await source("app/api/restock/route.ts");
  assert.match(route, /eq\(productVariants\.active, true\)[\s\S]*\.for\("update"\)[\s\S]*variant.stock > variant.reserved[\s\S]*status: 409[\s\S]*tx.insert\(restockSubscriptions\)/);
});

test("a normal retry sends only missing mail and a forced store copy never replays a receipt", async () => {
  const { shouldSendOrderMail } = await import("../lib/order-notifications");
  const legacy = { adminNotificationStatus: "sent", customerNotificationStatus: null, adminNotifiedAt: null } as const;
  assert.equal(shouldSendOrderMail(legacy, "admin"), false);
  assert.equal(shouldSendOrderMail(legacy, "admin", true), true);
  assert.equal(shouldSendOrderMail(legacy, "customer"), false);
  assert.equal(shouldSendOrderMail(legacy, "customer", true), false);
  assert.equal(shouldSendOrderMail({ ...legacy, adminNotificationStatus: "failed", adminNotifiedAt: "2026-01-15 00:00:00" }, "customer"), false);
  assert.equal(shouldSendOrderMail({ ...legacy, adminNotificationStatus: "pending" }, "customer"), true);
  assert.equal(shouldSendOrderMail({ ...legacy, customerNotificationStatus: "sent" }, "customer", true), false);
  assert.equal(shouldSendOrderMail({ ...legacy, customerNotificationStatus: "pending" }, "customer"), true);
  assert.equal(shouldSendOrderMail({ ...legacy, customerNotificationStatus: "failed" }, "customer"), true);
  assert.equal(shouldSendOrderMail({ ...legacy, customerNotificationStatus: "failed" }, "admin"), false);
  assert.equal(shouldSendOrderMail({ ...legacy, adminNotificationStatus: "failed", customerNotificationStatus: "sent" }, "admin"), true);
});

test("customer replies go to the shop and both delivery outcomes update the order timestamp", async () => {
  const notifications = await source("lib/order-notifications.ts");
  assert.match(notifications, /html: customerHtml, replyTo: config.adminEmail/);
  assert.match(notifications, /adminNotificationStatus: status, [^\n]+, updatedAt \}/);
  assert.match(notifications, /customerNotificationStatus: status, updatedAt \}/);
  assert.match(await source("app/admin/admin-dashboard.tsx"), /action: "retry_notification"/);
});

test("polling picks up remote shipment and hold changes while retaining only explicit edits", async () => {
  const { editTracking } = await import("../lib/admin-order-tracking");
  const saved = { courierName: "", trackingNumber: "", trackingUrl: "", status: "paid", legalHold: false };
  const edits = editTracking(saved, {}, { courierName: "Courier" });
  const fresh = { ...saved, trackingNumber: "AWB123", trackingUrl: "https://example.test/123", status: "shipped", legalHold: true };
  assert.deepEqual({ ...fresh, ...edits }, { ...fresh, courierName: "Courier" });
  assert.deepEqual(editTracking(fresh, edits, { courierName: "" }), {});
  assert.deepEqual(editTracking(fresh, {}, { trackingNumber: "" }), { trackingNumber: "" });
});

test("order writes send only edited fields and guard status transitions against concurrent changes", async () => {
  const dashboard = await source("app/admin/admin-dashboard.tsx");
  assert.match(dashboard, /JSON.stringify\(\{ id: order.id, expectedStatus: order.status, status, \.\.\.edits \}\)/);
  assert.match(dashboard, /JSON.stringify\(\{ id: order.id, legalHold \}\)/);
  assert.match(dashboard, /if \(busy\) return;\s+let active = true;[\s\S]*?\[orderLimit, busy\]/);
  const route = await source("app/api/admin/orders/route.ts");
  assert.match(await source("lib/admin-order-tracking.ts"), /if \(value === undefined\) continue;/);
  assert.match(route, /validateTrackingEdits\(payload\);[\s\S]*?status: 400/);
  assert.match(route, /legalHold: typeof payload.legalHold === "boolean" \? payload.legalHold : undefined/);
  assert.match(route, /eq\(orders.status, order.status\), eq\(orders.paymentStatus, order.paymentStatus\)[\s\S]*?if \(!updated.affectedRows\)[\s\S]*?status: 409/);
});

test("reject overlong tracking edits without truncating, allow complete boundary values and preserve omitted fields", async () => {
  const { validateTrackingEdits } = await import("../lib/admin-order-tracking");
  const baseUrl = "https://courier.example.test/track/";
  const fullUrl = baseUrl + "x".repeat(500 - baseUrl.length);
  const valid = { courierName: "A".repeat(100), trackingNumber: "B".repeat(120), trackingUrl: fullUrl };
  assert.deepEqual(validateTrackingEdits(valid), { tracking: valid });
  assert.deepEqual(validateTrackingEdits({ trackingUrl: "" }), { tracking: { trackingUrl: "" } });
  assert.deepEqual(validateTrackingEdits({ trackingUrl: "< https://courier.example.test/track > " }), { tracking: { trackingUrl: "https://courier.example.test/track" } });
  assert.deepEqual(validateTrackingEdits({ courierName: " A " }), { tracking: { courierName: "A" } });
  for (const [key, value] of Object.entries(valid)) {
    assert.ok("error" in validateTrackingEdits({ [key]: value + "x" }));
  }
  assert.ok("error" in validateTrackingEdits({ trackingUrl: "http://example.test" }));
});
