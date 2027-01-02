import assert from "node:assert/strict";
import test from "node:test";
import type { CatalogProduct, CatalogVariant } from "../lib/catalog";
import { productEditorErrorTarget, productErrorsFromServer, productInventorySnapshot, updateFreeSizeStock } from "../app/admin/product-editor-support";

const variants: CatalogVariant[] = [
  { id: 1, size: "One size", sku: "ONE", stock: 8, availableStock: 5, reservedStock: 3, active: true },
  { id: 2, size: "M", sku: "M", stock: 9, availableStock: 9, reservedStock: 0, active: false },
];
const freeSize = { hasSizes: false, variants } as CatalogProduct;

test("editor errors route to the section and specific focus target, including hidden photos", () => {
  assert.deepEqual(productEditorErrorTarget("images"), { section: "photos", id: "product-editor-images" });
  assert.deepEqual(productEditorErrorTarget("compareAt"), { section: "details", id: "product-editor-compare-at" });
  assert.deepEqual(productEditorErrorTarget("hasSizes"), { section: "inventory", id: "product-editor-inventory-error" });
  assert.deepEqual(productEditorErrorTarget("status"), { section: "visibility", id: "product-editor-visibility" });
  const comparison = "Enter a valid compare-at price";
  assert.deepEqual(productErrorsFromServer(comparison), { compareAt: comparison });
  const conflict = "Stock is reserved by an open checkout.";
  assert.deepEqual(productErrorsFromServer(conflict), { hasSizes: conflict });
  assert.deepEqual(productErrorsFromServer("Request failed"), {});
});

test("inventory snapshot initializes from the opened product, including inactive historical rows", () => {
  assert.deepEqual(productInventorySnapshot(freeSize), {
    conversionStock: 8,
    expected: [{ id: 1, stock: 8 }, { id: 2, stock: 9 }],
  });
  const sized = { ...freeSize, hasSizes: true, variants: variants.map((variant) => ({ ...variant, active: variant.size === "M" })) };
  assert.deepEqual(productInventorySnapshot(sized), { conversionStock: 9, expected: [{ id: 1, stock: 8 }, { id: 2, stock: 9 }] });
  assert.deepEqual(productInventorySnapshot(undefined), { conversionStock: 0, expected: [] });
});

test("same-mode one-size entry updates the existing variant, preserves reservations and zero stock; conversion does not touch variants", () => {
  const changed = updateFreeSizeStock(variants, 6, false);
  assert.equal(changed[0].stock, 6);
  assert.equal(changed[0].reservedStock, 3);
  assert.deepEqual(changed[1], variants[1]);
  assert.equal(variants[0].stock, 8);
  assert.equal(updateFreeSizeStock(variants, 0, false)[0].stock, 0);
  assert.strictEqual(updateFreeSizeStock(variants, 4, true), variants);
});
