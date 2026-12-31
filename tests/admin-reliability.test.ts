import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
const source = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("admin keeps failures visible, refreshes known orders and scopes uploads to their product", async () => {
  const dashboard = await source("app/admin/admin-dashboard.tsx");
  assert.match(dashboard, /current\?\.id === targetId/);
  assert.match(dashboard, /const fresh = incoming.get\(order.id\)/);
  assert.match(dashboard, /showNewProduct\(result.productId\)/);
  assert.match(dashboard, /unavailable.includes\("Orders"\)/);
  for (const file of ["app/admin/page.tsx", "app/api/admin/imports/route.ts"]) {
    assert.match(await source(file), /eq\(instagramImports.status, "pending"\)[^;]+orderBy\(desc\(instagramImports.id\)\).limit\(101\)/);
  }
});

test("restock requests can be renewed and customer mail is tracked separately", async () => {
  assert.match(await source("app/api/restock/route.ts"), /onDuplicateKeyUpdate\(\{ set: \{ notifiedAt: null/);
  assert.match(await source("scripts/migrate-hostinger.ts"), /0015_customer_notification/);
  assert.match(await source("lib/order-notifications.ts"), /Promise.allSettled\(\[notify\("admin"\), notify\("customer"\)\]/);
});
