import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { cancelPendingOrderAndRelease, markPaymentAttemptFailed } from "../lib/orders";
import { closeDbPool, dbTestsEnabled } from "./helpers/db-guard";
import { fixtureTag, readVariant, removeFixtures, seedOrder, seedVariant } from "./helpers/shop-fixtures";

const enabled = dbTestsEnabled();
const tag = fixtureTag();

describe("order stock", { skip: !enabled && "needs RUN_DB_TESTS=1 and a local *test* database" }, () => {
  after(async () => {
    if (enabled) await removeFixtures(tag);
    await closeDbPool();
  });

  test("a failed payment attempt keeps the reservation, and cancelling then releases it exactly once", async () => {
    // 3 reserved = 2 for this order + 1 for another buyer.
    const { productId, variantId } = await seedVariant(tag, { stock: 5, reservedStock: 3 });
    const orderId = await seedOrder(tag, { productId, variantId, quantity: 2, status: "pending_payment", paymentStatus: "pending" });

    assert.equal(await markPaymentAttemptFailed(orderId), true);
    assert.equal((await readVariant(variantId)).reservedStock, 3, "the customer may still retry, so the units stay held");

    assert.equal(await cancelPendingOrderAndRelease(orderId, false, true), true);
    assert.equal((await readVariant(variantId)).reservedStock, 1, "only this order's 2 units are released");

    assert.equal(await cancelPendingOrderAndRelease(orderId, false, true), false, "a second cancel does nothing");
    const after = await readVariant(variantId);
    assert.equal(after.reservedStock, 1, "the other buyer's unit is still held");
    assert.equal(after.stock, 5, "sellable stock is untouched");
  });
});
