import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("admin activity is a dedicated, searchable and filterable workspace", async () => {
  const [page, dashboard] = await Promise.all([
    readFile(new URL("../app/admin/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/admin/admin-dashboard.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(page, /from\(systemEvents\)[\s\S]*limit\(200\)/);
  assert.match(dashboard, /type ActivityCategory/);
  assert.match(dashboard, /id: "activity", label: "Activity"/);
  assert.match(dashboard, /tab === "activity"/);
  assert.match(dashboard, /activityCategoryFilter/);
  assert.match(dashboard, /activitySeverityFilter/);
  assert.match(dashboard, /Search activity/);
  assert.match(dashboard, /activityLabel/);
  assert.doesNotMatch(dashboard, /<article className="admin-card admin-activity"/);
});

test("admin overview surfaces active products that need restocking", async () => {
  const [dashboard, panel, discovery] = await Promise.all([
    readFile(new URL("../app/admin/admin-dashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/admin/admin-notifications-panel.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/admin/admin-catalogue-discovery.ts", import.meta.url), "utf8"),
  ]);
  assert.match(discovery, /LOW_STOCK_THRESHOLD = 5/);
  assert.match(dashboard, /lowStockProducts = products\.filter\(isLowStockProduct\)/);
  assert.match(dashboard, /showProductQueue\("low_stock"\)/);
  assert.match(panel, /admin-notification-panel/);
  assert.match(panel, /admin-notification-icon stock/);
  assert.match(dashboard, /openProduct\(product\.id\)/);
  assert.match(panel, /Out of stock/);
});

test("admin overview alerts on captured paid orders waiting for fulfilment", async () => {
  const [dashboard, panel] = await Promise.all([
    readFile(new URL("../app/admin/admin-dashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/admin/admin-notifications-panel.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(dashboard, /paidOrderAlerts = orders\.filter/);
  assert.match(panel, /Payment received/);
  assert.match(panel, /admin-notification-icon payment/);
  assert.match(dashboard, /notificationCount/);
  assert.match(dashboard, /setOrderFilter\("to_pack"\)/);
});

test("notification bell says what it counts and its panel id always exists for aria-controls", async () => {
  const panel = await readFile(new URL("../app/admin/admin-notifications-panel.tsx", import.meta.url), "utf8");
  assert.match(panel, /Notifications: \$\{summary\}/);
  assert.match(panel, /\$\{paidOrders\.length === 1 \? "order" : "orders"\} to pack/);
  assert.match(panel, /low on stock/);
  assert.match(panel, /id="admin-notification-panel"[^\n]*hidden=\{!open\}/);
  assert.match(panel, /aria-labelledby="admin-notification-heading"/);
});

test("admin product rows open the selected product editor", async () => {
  const dashboard = await readFile(new URL("../app/admin/admin-dashboard.tsx", import.meta.url), "utf8");
  assert.match(dashboard, /function openProduct\(id: string\)/);
  assert.match(dashboard, /onClick=\{\(\) => selectProduct\(product\.id\)\}/);
  assert.match(dashboard, /function selectProduct\(id: string\)[\s\S]*?openProduct\(id\)/);
  assert.match(dashboard, /setTab\("products"\)/);
});

test("admin refreshes orders while the overview is open", async () => {
  const [dashboard, ordersRoute, orderData] = await Promise.all([
    readFile(new URL("../app/admin/admin-dashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/admin/orders/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/admin-order-data.ts", import.meta.url), "utf8"),
  ]);
  assert.match(dashboard, /setInterval\(refreshOrders, 30_000\)/);
  assert.match(ordersRoute, /getAdminOrdersPage/);
  assert.match(orderData, /orderItems/);
  assert.match(orderData, /itemsByOrder/);
});
