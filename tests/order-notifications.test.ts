import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import nodemailer from "nodemailer";
import { getDb } from "../db";
import { orders } from "../db/schema";
import { sendPaidOrderNotifications } from "../lib/order-notifications";

test("notification delivery survives a lost status write and prevents duplicate concurrent sends", {
  skip: process.env.RUN_NOTIFICATION_DB_TEST !== "1" && "Requires a disposable local preview database",
}, async (t) => {
  assert.equal(process.env.DB_HOST, "127.0.0.1");
  assert.equal(process.env.DB_NAME, "preview");
  const db = getDb();
  const pool = db.$client;
  const getConnection = pool.getConnection.bind(pool);
  const id = crypto.randomUUID();
  const buyer = "customer@example.test";
  const owner = "shop@example.test";
  const settings = {
    EMAIL_FROM: owner, ORDER_NOTIFICATION_EMAIL: owner,
    SMTP_HOST: "127.0.0.1", SMTP_USER: "local", SMTP_PASSWORD: "local", SMTP_PORT: "1",
  };
  const previous = Object.fromEntries(Object.keys(settings).map((key) => [key, process.env[key]]));
  Object.assign(process.env, settings);
  t.after(async () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await db.delete(orders).where(eq(orders.id, id));
    await pool.end();
  });
  await db.insert(orders).values({
    id, orderNumber: "CAS" + Date.now(), customerName: "Sample", email: buyer,
    phone: "0000000000", addressLine1: "Sample", city: "Sample", state: "Sample",
    postalCode: "400001", subtotalPaise: 249900, totalPaise: 249900,
    status: "paid", paymentStatus: "captured",
  });
  const read = async () => (await db.select().from(orders).where(eq(orders.id, id)))[0];
  assert.equal((await read()).customerNotificationStatus, "pending");

  let failRecipient: string | null = buyer;
  let loseStatusWrite = true;
  let changeReceiptDuringNullMark = false;
  let markAdminDuringNullMark = false;
  let calls: string[] = [];
  let queries: string[] = [];
  t.mock.method(nodemailer, "createTransport", () => ({
    sendMail: async ({ to }: { to: string }) => {
      calls.push(to);
      // Keep one delivery active long enough for another worker to contend for its lock.
      await new Promise((resolve) => setTimeout(resolve, 50));
      if (to === failRecipient) throw new Error("Simulated SMTP failure");
    },
  }));
  t.mock.method(pool, "getConnection", async () => {
    const connection = await getConnection();
    const query = connection.query.bind(connection);
    connection.query = (async (statement: { sql: string } | string, params: unknown[]) => {
      const sql = typeof statement === "string" ? statement : statement.sql;
      queries.push(sql);
      if (changeReceiptDuringNullMark && sql.includes("customer_notification_status") && params[0] === "pending") {
        changeReceiptDuringNullMark = false;
        await query(
          markAdminDuringNullMark
            ? "UPDATE orders SET customer_notification_status = ?, admin_notification_status = ?, admin_notified_at = CURRENT_TIMESTAMP WHERE id = ?"
            : "UPDATE orders SET customer_notification_status = ? WHERE id = ?",
          markAdminDuringNullMark ? ["sent", "sent", id] : ["sent", id],
        );
        markAdminDuringNullMark = false;
      }
      if (loseStatusWrite && sql.includes("set `customer_notification_status` = ?") && params[0] === "failed") {
        throw new Error("Simulated lost delivery status write");
      }
      // mysql2 has separate string and QueryOptions overloads. Narrowing here
      // keeps the original query options intact (including rowsAsArray).
      if (typeof statement === "string") return query(statement, params);
      return query(statement, params);
    }) as typeof connection.query;
    return connection;
  });

  for (const initialReceipt of ["pending", null] as const) {
    // The NULL case covers an older order that had never reached either mailbox.
    await db.update(orders).set({
      customerNotificationStatus: initialReceipt, adminNotificationStatus: "pending", adminNotifiedAt: null,
    }).where(eq(orders.id, id));
    failRecipient = buyer;
    loseStatusWrite = true;
    calls = [];
    assert.equal(await sendPaidOrderNotifications(id), false);
    assert.equal((await read()).adminNotificationStatus, "sent");
    assert.equal((await read()).customerNotificationStatus, "pending");
    assert.deepEqual(calls.sort(), [buyer, owner].sort());

    failRecipient = null;
    loseStatusWrite = false;
    calls = [];
    const outcomes = await Promise.all([sendPaidOrderNotifications(id), sendPaidOrderNotifications(id)]);
    assert.deepEqual(outcomes.sort(), [false, true]);
    assert.deepEqual(calls, [buyer]);
    assert.equal((await read()).customerNotificationStatus, "sent");

    calls = [];
    queries = [];
    assert.equal(await sendPaidOrderNotifications(id), false);
    assert.equal(calls.length, 0);
    assert.equal(queries.some((sql) => sql.includes("order_items")), false);
  }

  // An independent writer may mark a historical NULL receipt sent after our
  // read but before the guarded pending update. Preserve the admin alert while
  // skipping a customer receipt that could otherwise be duplicated.
  await db.update(orders).set({
    customerNotificationStatus: null, adminNotificationStatus: "pending", adminNotifiedAt: null,
  }).where(eq(orders.id, id));
  failRecipient = null;
  loseStatusWrite = false;
  changeReceiptDuringNullMark = true;
  calls = [];
  assert.equal(await sendPaidOrderNotifications(id), true);
  assert.deepEqual(calls, [owner]);
  assert.equal((await read()).customerNotificationStatus, "sent");
  assert.equal((await read()).adminNotificationStatus, "sent");

  await db.update(orders).set({
    customerNotificationStatus: null, adminNotificationStatus: "pending", adminNotifiedAt: null,
  }).where(eq(orders.id, id));
  changeReceiptDuringNullMark = true;
  markAdminDuringNullMark = true;
  calls = [];
  assert.equal(await sendPaidOrderNotifications(id), false);
  assert.deepEqual(calls, []);
  assert.equal((await read()).adminNotificationStatus, "sent");

  // Historic delivered store alerts must not replay unknown receipts.
  await db.update(orders).set({ customerNotificationStatus: null }).where(eq(orders.id, id));
  assert.equal(await sendPaidOrderNotifications(id), false);
  assert.equal(await sendPaidOrderNotifications(id, true), true);
  assert.deepEqual(calls, [owner]);

  // If the store mailbox fails, or is not configured, the customer still
  // receives a paid-order confirmation. Only the missing store alert retries.
  for (const adminConfigured of [true, false]) {
    calls = [];
    failRecipient = owner;
    process.env.ORDER_NOTIFICATION_EMAIL = adminConfigured ? owner : "";
    await db.update(orders).set({
      adminNotificationStatus: "pending", adminNotifiedAt: null, customerNotificationStatus: "pending",
    }).where(eq(orders.id, id));
    assert.equal(await sendPaidOrderNotifications(id), false);
    assert.equal((await read()).customerNotificationStatus, "sent");
    assert.equal((await read()).adminNotificationStatus, adminConfigured ? "failed" : "not_configured");
    assert.ok(calls.includes(buyer));
    failRecipient = null;
    process.env.ORDER_NOTIFICATION_EMAIL = owner;
    calls = [];
    assert.equal(await sendPaidOrderNotifications(id), true);
    assert.deepEqual(calls, [owner]);
  }
});
