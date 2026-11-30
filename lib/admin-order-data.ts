import { and, desc, eq, inArray, lt, or } from "drizzle-orm";
import { getDb } from "../db";
import { orderItems, orders } from "../db/schema";

export type AdminOrder = typeof orders.$inferSelect & {
  items: Array<{ productName: string; size: string; quantity: number; unitPricePaise: number; totalPaise: number }>;
};

export type OrderCursor = Pick<AdminOrder, "createdAt" | "id">;

export async function getAdminOrdersPage(limit: number, before?: OrderCursor): Promise<AdminOrder[]> {
  const db = getDb();
  const orderRows = await db.select().from(orders)
    .where(before ? or(lt(orders.createdAt, before.createdAt), and(eq(orders.createdAt, before.createdAt), lt(orders.id, before.id))) : undefined)
    .orderBy(desc(orders.createdAt), desc(orders.id)).limit(limit);
  const itemRows = orderRows.length
    ? await db.select({ orderId: orderItems.orderId, productName: orderItems.productName, size: orderItems.size, quantity: orderItems.quantity, unitPricePaise: orderItems.unitPricePaise, totalPaise: orderItems.totalPaise }).from(orderItems).where(inArray(orderItems.orderId, orderRows.map((order) => order.id)))
    : [];
  const itemsByOrder = new Map<string, AdminOrder["items"]>();
  for (const item of itemRows) {
    const items = itemsByOrder.get(item.orderId) ?? [];
    items.push({ productName: item.productName, size: item.size, quantity: item.quantity, unitPricePaise: item.unitPricePaise, totalPaise: item.totalPaise });
    itemsByOrder.set(item.orderId, items);
  }
  return orderRows.map((order) => ({ ...order, items: itemsByOrder.get(order.id) ?? [] }));
}
