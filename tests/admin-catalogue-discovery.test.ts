import test from "node:test";
import assert from "node:assert/strict";
import type { CatalogProduct } from "../lib/catalog";
import { activePhysicalStock, filterAdminProducts, isLowStockProduct, isMissingWeightProduct } from "../app/admin/admin-catalogue-discovery";

function product(name: string, status: CatalogProduct["status"], weight: number, stock: number, inactiveStock = 0): CatalogProduct {
  return {
    id: name, name, status, packedWeightGrams: weight, category: "Festive collection",
    variants: [
      { id: 1, size: "M", sku: "M", stock, active: true, reservedStock: stock, availableStock: 0 },
      { id: 2, size: "L", sku: "L", stock: inactiveStock, active: false, reservedStock: 0, availableStock: inactiveStock },
    ],
  } as CatalogProduct;
}

test("catalogue search combines with every discovery filter without changing order or active-stock semantics", () => {
  const products = [
    product("Pearl Set", "active", 400, 5),
    product("Rose Set", "active", 0, 4, 20),
    product("Midnight", "active", 700, 0),
    product("Unpublished", "draft", 0, 0),
    product("Old Set", "archived", 0, 2),
  ];
  const names = (rows: CatalogProduct[]) => rows.map((row) => row.name);
  assert.equal(activePhysicalStock(products[1]), 4);
  assert.equal(isLowStockProduct(products[0]), false, "five is not below the existing threshold");
  assert.equal(isMissingWeightProduct(products[3]), false, "drafts are not live shipping-weight problems");
  assert.deepEqual(names(filterAdminProducts(products, "all", "  FESTIVE ")), names(products));
  assert.deepEqual(names(filterAdminProducts(products, "active", "")), ["Pearl Set", "Rose Set", "Midnight"]);
  assert.deepEqual(names(filterAdminProducts(products, "draft", "")), ["Unpublished"]);
  assert.deepEqual(names(filterAdminProducts(products, "archived", "")), ["Old Set"]);
  assert.deepEqual(names(filterAdminProducts(products, "low_stock", "")), ["Rose Set", "Midnight"]);
  assert.deepEqual(names(filterAdminProducts(products, "low_stock", "rose")), ["Rose Set"]);
  assert.deepEqual(names(filterAdminProducts(products, "missing_weight", "")), ["Rose Set"]);
  assert.deepEqual(filterAdminProducts(products, "low_stock", "no match"), []);
  const styled = product("𝑅𝑜𝑠𝑒 Set", "active", 700, 2);
  assert.deepEqual(filterAdminProducts([styled], "all", "rose"), [styled]);
});

test("mobile catalogue can return from the editor without discarding the selected draft", async () => {
  const { readFile } = await import("node:fs/promises");
  const [dashboard, styles] = await Promise.all([
    readFile(new URL("../app/admin/admin-dashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/admin/admin-home-catalogue.css", import.meta.url), "utf8"),
  ]);
  assert.match(dashboard, /function backToProductList\(\) \{[\s\S]*?setMobileProductDetail\(false\)/);
  const returnHandler = dashboard.slice(dashboard.indexOf("function backToProductList()"), dashboard.indexOf("function selectProduct("));
  assert.doesNotMatch(returnHandler, /setDraft\(|setSelectedId\(|confirmDiscardChanges\(/);
  assert.match(dashboard, /showMobileProductDetail\(\)/);
  assert.match(styles, /@media \(max-width: 850px\)[\s\S]*?\.product-admin-layout:not\(\.catalogue-detail-visible\) \.product-editor \{ display: none;/);
  assert.match(styles, /\.product-admin-layout\.catalogue-detail-visible \.catalogue-discovery \{ display: none;/);
});
