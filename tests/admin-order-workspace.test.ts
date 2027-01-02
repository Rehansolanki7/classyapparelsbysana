import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("orders use a compact record list and one detail selected from all loaded orders", async () => {
  const dashboard = await readFile(new URL("../app/admin/admin-dashboard.tsx", import.meta.url), "utf8");
  const start = dashboard.indexOf('{tab === "orders" && <div className="orders-admin">');
  const workspace = dashboard.slice(start, dashboard.indexOf('{tab === "coupons" &&', start));
  assert.match(dashboard, /const selectedOrder = orders\.find\(\(order\) => order\.id === selectedOrderId\)/);
  assert.match(workspace, /selectedOrder \? \(\(\) =>/);
  assert.match(workspace, /data-order-record=\{order\.id\}/);
  assert.match(workspace, /aria-label="Back to orders"/);
  assert.match(workspace, /<details className="order-filter-details">/);
  assert.match(workspace, /Date filter active/);
  assert.match(dashboard, /button\.dataset\.orderRecord === previousId/);
  assert.match(dashboard, /\.order-filter-tabs button\[aria-pressed='true'\]/);
  assert.match(workspace, /downloadOrders\("filtered"\)/);
  assert.match(workspace, /downloadOrders\("all"\)/);
  assert.match(workspace, /shownOrderCount \+ ADMIN_ORDER_PAGE_SIZE/);
});
