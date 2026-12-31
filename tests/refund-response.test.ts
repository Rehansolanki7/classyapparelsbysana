import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { getDb } from "../db";
import { orders } from "../db/schema";
import { completeRefundOnce, recordPendingRefund } from "../lib/orders";
import { requestFullRefund } from "../lib/refunds";

test("an earlier refund webhook wins over a late pending response", {
  skip: process.env.RUN_REFUND_DB_TEST !== "1" && "Requires a disposable local preview database",
}, async (t) => {
  assert.equal(process.env.DB_HOST, "127.0.0.1");
  assert.equal(process.env.DB_NAME, "preview");
  const db = getDb();
  const id = crypto.randomUUID();
  const refundId = "test-" + id;
  const key = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  t.after(async () => {
    if (key === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = key;
    if (secret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = secret;
    await db.delete(orders).where(eq(orders.id, id));
    await global.classyApparelsPool?.end();
  });
  process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_SECRET = "local-test";
  await db.insert(orders).values({
    id, orderNumber: "CAS" + Date.now(), customerName: "Test", email: "sample@example.test",
    phone: "0000000000", addressLine1: "Sample", city: "Sample", state: "Sample",
    postalCode: "400001", subtotalPaise: 249900, totalPaise: 249900,
    razorpayPaymentId: "test-" + id, status: "paid", paymentStatus: "captured",
  });
  let attempts = 0;
  t.mock.method(globalThis, "fetch", async () => {
    attempts += 1;
    if (attempts === 1) return Response.json({ error: "Try again" }, { status: 503 });
    assert.equal(await completeRefundOnce(id, refundId), true);
    return Response.json({ id: refundId, status: "pending" });
  });
  assert.equal(await requestFullRefund(id), "not_eligible");
  assert.equal(attempts, 0);
  await db.update(orders).set({ status: "refund_pending" }).where(eq(orders.id, id));
  assert.equal(await requestFullRefund(id), "failed");
  const [failed] = await db.select().from(orders).where(eq(orders.id, id));
  assert.equal(failed.status, "refund_pending");
  assert.equal(failed.refundId, null);
  assert.equal(await requestFullRefund(id), "processed");
  assert.equal(attempts, 2);
  assert.equal(await recordPendingRefund(id, refundId), "processed");
  assert.equal(await recordPendingRefund(id, "unrelated"), "failed");
  const [row] = await db.select().from(orders).where(eq(orders.id, id));
  assert.equal(row.status, "refunded");
  assert.equal(row.paymentStatus, "refunded");
  assert.equal(row.refundId, refundId);
});
