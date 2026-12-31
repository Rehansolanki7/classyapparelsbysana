import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { FALLBACK_PRODUCT, forStorefront } from "../lib/catalog";

test("storefront hides disabled and historical sizes but keeps active sold-out sizes for restock", () => {
  const [small, medium, large, single] = FALLBACK_PRODUCT.variants;
  const product = {
    ...FALLBACK_PRODUCT,
    variants: [
      { ...small, active: false },
      { ...medium, availableStock: 0, reservedStock: medium.stock },
      { ...large, availableStock: 2, reservedStock: large.stock - 2 },
      { ...single, size: "One size" },
    ],
  };
  const view = forStorefront(product);
  assert.deepEqual(view.variants.map(({ size, stock }) => [size, stock]), [["M", 0], ["L", 2]]);
  assert.equal(product.variants.length, 4);
  assert.equal(product.variants[1].stock, medium.stock);
  const freeSize = { ...product, hasSizes: false };
  assert.deepEqual(forStorefront(freeSize).variants.map(v => v.size), ["One size"]);
  freeSize.variants[3].active = false;
  assert.deepEqual(forStorefront(freeSize).variants, []);
});

test("starter backfills run as migrations independently of opt-in demo seeding", async () => {
  const read = (file: string) => readFile(new URL("../" + file, import.meta.url), "utf8");
  const runner = await read("scripts/migrate-hostinger.ts");
  const beforeSeedGate = runner.split("if (process.env.SEED_DEMO_CATALOG")[0];
  assert.match(beforeSeedGate, /"0005_shipping_seed_fix".*"0008_managed_categories"/);
  assert.match(beforeSeedGate, /for \(const version of migrations\)/);
  assert.doesNotMatch(runner, /UPDATE products SET (packed_weight_grams|category_id)/i);
  assert.match(await read("drizzle-hostinger/0005_shipping_seed_fix.sql"), /WHERE id = 'sea-mist-set' AND packed_weight_grams = 0/);
  assert.match(await read("drizzle-hostinger/0008_managed_categories.sql"), /WHERE `category_id` IS NULL/);
});
