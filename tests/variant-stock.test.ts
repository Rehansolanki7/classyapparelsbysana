import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, describe, test } from "node:test";
import { eq } from "drizzle-orm";
import { getDb } from "../db";
import { productVariants } from "../db/schema";
import { saveVariantEdit } from "../lib/orders";
import { closeDbPool, dbTestsEnabled } from "./helpers/db-guard";
import { fixtureTag, readVariant, removeFixtures, seedVariant } from "./helpers/shop-fixtures";

const enabled = dbTestsEnabled();
const tag = fixtureTag();

/** A customer buys while the admin has the product form open. */
async function saleDecrements(variantId: number, units: number) {
  const [row] = await getDb().select({ stock: productVariants.stock }).from(productVariants).where(eq(productVariants.id, variantId));
  await getDb().update(productVariants).set({ stock: row.stock - units }).where(eq(productVariants.id, variantId));
}

describe("admin variant edits (needs RUN_DB_TESTS=1 and a local *test* database)", { skip: !enabled && "needs RUN_DB_TESTS=1 and a local *test* database" }, () => {
  after(async () => {
    if (enabled) await removeFixtures(tag);
    await closeDbPool();
  });

  const edit = (productId: string, variantId: number, fields: { stock: number; active: boolean; expectedStock?: number }) =>
    saveVariantEdit(getDb(), { id: variantId, productId, ...fields });

  test("saving without touching the stock number keeps stock that sales have since reduced", async () => {
    const { productId, variantId } = await seedVariant(tag, { stock: 10 });
    await saleDecrements(variantId, 2); // live stock is now 8
    assert.equal(await edit(productId, variantId, { stock: 10, expectedStock: 10, active: false }), true);
    const row = await readVariant(variantId);
    assert.equal(row.stock, 8, "the sale must not be undone");
    assert.equal(row.active, false, "the other edit is still saved");
  });

  test("changing the stock number from an out-of-date view is refused and writes nothing", async () => {
    const { productId, variantId } = await seedVariant(tag, { stock: 10 });
    await saleDecrements(variantId, 2);
    assert.equal(await edit(productId, variantId, { stock: 20, expectedStock: 10, active: false }), false);
    const row = await readVariant(variantId);
    assert.equal(row.stock, 8);
    assert.equal(row.active, true);
  });

  test("changing the stock number from an up-to-date view is saved", async () => {
    const { productId, variantId } = await seedVariant(tag, { stock: 8 });
    assert.equal(await edit(productId, variantId, { stock: 12, expectedStock: 8, active: true }), true);
    assert.equal((await readVariant(variantId)).stock, 12);
  });

  test("an edit that sends no expected stock still writes the number it was given", async () => {
    const { productId, variantId } = await seedVariant(tag, { stock: 8 });
    assert.equal(await edit(productId, variantId, { stock: 3, active: true }), true);
    assert.equal((await readVariant(variantId)).stock, 3);
  });

  test("a refused stock edit rolls back the other changes saved in the same transaction", async () => {
    class Refused extends Error {}
    const first = await seedVariant(tag, { stock: 10 });
    const second = await seedVariant(tag, { stock: 10 });
    await saleDecrements(second.variantId, 1); // the admin's view of the second variant is now out of date
    await assert.rejects(
      getDb().transaction(async (tx) => {
        assert.equal(await saveVariantEdit(tx, { id: first.variantId, productId: first.productId, stock: 10, expectedStock: 10, active: false }), true);
        if (!(await saveVariantEdit(tx, { id: second.variantId, productId: second.productId, stock: 20, expectedStock: 10, active: true }))) throw new Refused();
      }),
      Refused,
    );
    assert.equal((await readVariant(first.variantId)).active, true, "the first variant's change was rolled back");
    assert.equal((await readVariant(second.variantId)).stock, 9);
  });

  test("two admins saving from the same view cannot both win", async () => {
    const { productId, variantId } = await seedVariant(tag, { stock: 10 });
    const results = await Promise.all([
      edit(productId, variantId, { stock: 15, expectedStock: 10, active: true }),
      edit(productId, variantId, { stock: 20, expectedStock: 10, active: true }),
    ]);
    assert.equal(results.filter(Boolean).length, 1);
    assert.ok([15, 20].includes((await readVariant(variantId)).stock));
  });
});

test("the product form sends the stock it loaded, and the server answers a conflict with 409", async () => {
  const [route, dashboard] = await Promise.all([
    readFile(new URL("../app/api/admin/products/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/admin/admin-dashboard.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(route, /saveVariantEdit\(/);
  assert.match(route, /status: 409/);
  assert.match(dashboard, /expectedStock/);
});
