import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { categorySlug } from "../lib/categories";

test("category slugs are compact, stable and URL safe", () => {
  assert.equal(categorySlug("Pakistani Suits"), "pakistani-suits");
  assert.equal(categorySlug("  Kaftans & Abayas  "), "kaftans-abayas");
  assert.equal(categorySlug("Été Collection"), "ete-collection");
});

test("managed-category migration retains the legacy category values", async () => {
  const root = new URL("../", import.meta.url);
  const migration = await readFile(new URL("drizzle-hostinger/0008_managed_categories.sql", root), "utf8");

  assert.match(migration, /CREATE TABLE `categories`/);
  assert.match(migration, /ADD COLUMN `category_id`/);
  assert.match(migration, /SELECT DISTINCT TRIM\(`category`\)/);
  assert.match(migration, /UPDATE `products`[\s\S]*SET `category_id`/);
});

test("category delivery estimates are optional and appear on product pages only when set", async () => {
  const root = new URL("../", import.meta.url);
  const [migration, migrationRunner, categoriesApi, catalog, productDetail, admin] = await Promise.all([
    readFile(new URL("drizzle-hostinger/0013_category_delivery_estimate.sql", root), "utf8"),
    readFile(new URL("scripts/migrate-hostinger.ts", root), "utf8"),
    readFile(new URL("app/api/admin/categories/route.ts", root), "utf8"),
    readFile(new URL("lib/catalog.ts", root), "utf8"),
    readFile(new URL("app/products/[slug]/product-detail.tsx", root), "utf8"),
    readFile(new URL("app/admin/admin-dashboard.tsx", root), "utf8"),
  ]);

  assert.match(migration, /ADD COLUMN `delivery_estimate` varchar\(120\) NOT NULL DEFAULT ''/);
  assert.match(migrationRunner, /0013_category_delivery_estimate/);
  assert.match(categoriesApi, /deliveryEstimate\?: string/);
  assert.match(categoriesApi, /deliveryEstimate, updatedAt/);
  assert.match(catalog, /deliveryEstimate: managedCategory\?\.deliveryEstimate \?\? ""/);
  assert.match(productDetail, /product\.deliveryEstimate\.trim\(\) &&/);
  assert.match(admin, /Delivery estimate \(optional\)/);
});
