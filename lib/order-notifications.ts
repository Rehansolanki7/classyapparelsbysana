import { createHash } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import type { RowDataPacket } from "mysql2/promise";
import { getDb } from "../db";
import { orderItems, orders } from "../db/schema";
import { notificationConfiguration } from "./integrations";
import { sendMail } from "./email";
import { countryName } from "./locations";

function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "'": "&#39;",
    '"': "&quot;",
  })[character] ?? character);
}

function rupees(paise: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
}

type DeliveryState = Pick<typeof orders.$inferSelect, "adminNotificationStatus" | "adminNotifiedAt" | "customerNotificationStatus">;

export function shouldSendOrderMail(order: DeliveryState, recipient: "admin" | "customer", forceAdmin = false) {
  if (recipient === "admin") return forceAdmin || order.adminNotificationStatus !== "sent";
  if (order.customerNotificationStatus === "sent") return false;
  // NULL is historical receipt state. New orders start explicitly pending.
  // Never replay receipts for older orders whose store delivery was recorded.
  if (!order.customerNotificationStatus && (order.adminNotificationStatus === "sent" || order.adminNotifiedAt)) return false;
  return true;
}

export async function sendPaidOrderNotifications(orderId: string, forceAdmin = false) {
  // GET_LOCK is connection-scoped and is shared by all Hostinger app workers.
  // Use the same connection for queries and status updates so simultaneous
  // deliveries cannot hold the whole pool while waiting on a second connection.
  const connection = await getDb().$client.getConnection();
  const lockName = "classy-mail:" + createHash("sha256")
    .update(`${process.env.DB_NAME}:\0${orderId}`).digest("hex").slice(0, 48);
  let acquired = false;
  let reusable = false;
  try {
    const [rows] = await connection.query<RowDataPacket[]>("SELECT GET_LOCK(?, 0) AS acquired", [lockName]);
    acquired = rows[0]?.acquired === 1;
    reusable = acquired || rows[0]?.acquired === 0;
    if (!acquired) return false;
    return await deliverOutstandingNotifications(drizzle({ client: connection }), orderId, forceAdmin);
  } finally {
    if (acquired) {
      try {
        const [rows] = await connection.query<RowDataPacket[]>("SELECT RELEASE_LOCK(?) AS released", [lockName]);
        reusable = rows[0]?.released === 1;
      } catch { reusable = false; }
    }
    if (reusable) connection.release();
    else connection.destroy();
  }
}

async function deliverOutstandingNotifications(db: MySql2Database, orderId: string, forceAdmin: boolean) {
  let [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order || order.paymentStatus !== "captured" || !["paid", "processing", "shipped", "delivered"].includes(order.status)) return false;

  let sendAdmin = shouldSendOrderMail(order, "admin", forceAdmin);
  let sendCustomer = shouldSendOrderMail(order, "customer", forceAdmin);
  if (!sendAdmin && !sendCustomer) return false;

  // An older, unnotified order may still have a NULL receipt status. Persist
  // the new delivery state before either recipient is attempted. If another
  // writer wins this guarded update, refresh the order and leave the customer
  // copy alone: that writer may already have sent it. The admin copy remains
  // independently due and must not be skipped with the customer copy.
  if (sendCustomer && order.customerNotificationStatus === null) {
    const [marked] = await db.update(orders)
      .set({ customerNotificationStatus: "pending", updatedAt: sql`CURRENT_TIMESTAMP` })
      .where(and(eq(orders.id, orderId), isNull(orders.customerNotificationStatus)));
    if (!marked.affectedRows) {
      const [currentOrder] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
      if (!currentOrder || currentOrder.paymentStatus !== "captured" || !["paid", "processing", "shipped", "delivered"].includes(currentOrder.status)) return false;
      order = currentOrder;
      sendAdmin = shouldSendOrderMail(order, "admin", forceAdmin);
      // A zero-row update means another writer changed the receipt state.
      // Defer the customer copy to a later retry to avoid racing that writer.
      sendCustomer = false;
      if (!sendAdmin) return false;
    }
  }

  const config = notificationConfiguration();
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  const itemRows = items.map((item) => `<tr><td style="padding:8px 0">${escapeHtml(item.productName)} · ${escapeHtml(item.size)} × ${item.quantity}</td><td style="padding:8px 0;text-align:right">${escapeHtml(rupees(item.totalPaise))}</td></tr>`).join("");
  const address = [order.addressLine1, order.addressLine2, order.city, order.state, order.postalCode, countryName(order.countryCode)].filter(Boolean).map(escapeHtml).join(", ");
  const customerNote = order.customerNote ? `<p style="padding:12px 14px;border-left:3px solid #d4a24c;background:#f8edda"><strong>Note for Sana</strong><br>${escapeHtml(order.customerNote).replace(/\n/g, "<br>")}</p>` : "";
  const siteUrl = (process.env.SITE_URL ?? "https://classyapparelsbysana.com").replace(/\/$/, "");
  const adminHtml = `<div style="font-family:Arial,sans-serif;color:#223133;max-width:640px"><h1 style="font-family:Georgia,serif;font-weight:400">New paid order ${escapeHtml(order.orderNumber)}</h1><p><strong>${escapeHtml(order.customerName)}</strong><br>${escapeHtml(order.phone)} · ${escapeHtml(order.email)}</p><p>${address}</p>${customerNote}<table style="width:100%;border-collapse:collapse;border-top:1px solid #d8dddd;border-bottom:1px solid #d8dddd">${itemRows}</table><p style="font-size:20px"><strong>Total: ${escapeHtml(rupees(order.totalPaise))}</strong></p><p><a href="${siteUrl}/admin" style="color:#5d9798">Open the Admin Studio</a></p></div>`;
  const trackingUrl = `${siteUrl}/track-order?order=${encodeURIComponent(order.orderNumber)}`;
  const customerHtml = `<div style="font-family:Arial,sans-serif;color:#223133;max-width:640px"><h1 style="font-family:Georgia,serif;font-weight:400">Your Classy Apparels order is confirmed</h1><p>Hi ${escapeHtml(order.customerName)},</p><p>We received your payment for order <strong>${escapeHtml(order.orderNumber)}</strong>.</p><p><a href="${trackingUrl}" style="display:inline-block;padding:12px 18px;background:#223133;color:#fff;text-decoration:none">Track your order</a></p><table style="width:100%;border-collapse:collapse;border-top:1px solid #d8dddd;border-bottom:1px solid #d8dddd">${itemRows}</table><p style="font-size:20px"><strong>Total: ${escapeHtml(rupees(order.totalPaise))}</strong></p><p>Delivery address: ${address}</p><p>Need help? Reply to this email or message us on WhatsApp.</p></div>`;

  async function notify(recipient: "admin" | "customer") {
    const admin = recipient === "admin";
    if (admin ? !sendAdmin : !sendCustomer) return true;
    const to = admin ? config.adminEmail : order.email;
    let status: "not_configured" | "sent" | "failed" = "not_configured";
    if (to && config.fromEmail) {
      try {
        await sendMail(admin
          ? { to, subject: `Paid order ${order.orderNumber} · ${rupees(order.totalPaise)}`, html: adminHtml, replyTo: order.email }
          : { to, subject: `Order ${order.orderNumber} confirmed`, html: customerHtml, replyTo: config.adminEmail || undefined });
        status = "sent";
      } catch { status = "failed"; }
    }
    const updatedAt = sql`CURRENT_TIMESTAMP`;
    await db.update(orders).set(admin
      ? { adminNotificationStatus: status, adminNotifiedAt: status === "sent" ? updatedAt : undefined, updatedAt }
      : { customerNotificationStatus: status, updatedAt }).where(eq(orders.id, orderId));
    return status === "sent";
  }
  // Both deliveries are independent. A failed store copy must not prevent
  // a paid customer from receiving their confirmation.
  const delivered = await Promise.allSettled([notify("admin"), notify("customer")]);
  return delivered.every(result => result.status === "fulfilled" && result.value);
}
