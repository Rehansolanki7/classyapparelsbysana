import { randomUUID } from "node:crypto";
import { eq, like } from "drizzle-orm";
import { getDb } from "../../db";
import { orderItems, orders, productVariants, products } from "../../db/schema";

/** Rows created here are named with the tag so removeFixtures can delete exactly them. */
export const fixtureTag = () => randomUUID().slice(0, 8);

export async function seedVariant(tag: string, { stock = 10, reservedStock = 0 } = {}) {
  const db = getDb();
  const productId = `fx-${tag}-${randomUUID().slice(0, 8)}`;
  await db.insert(products).values({ id: productId, slug: productId, name: "Fixture product", status: "active" });
  const inserted = await db.insert(productVariants).values({ productId, size: "M", sku: `${productId}-M`, stock, reservedStock });
  return { productId, variantId: inserted[0].insertId };
}

export async function seedOrder(
  tag: string,
  order: { productId: string; variantId: number; quantity: number; status: "pending_payment" | "payment_failed" | "paid"; paymentStatus: "pending" | "failed" | "captured" },
) {
  const db = getDb();
  const id = randomUUID();
  await db.insert(orders).values({
    id,
    orderNumber: `FX-${tag}-${id.slice(0, 6)}`,
    status: order.status,
    paymentStatus: order.paymentStatus,
    customerName: "Fixture customer",
    email: `fx-${tag}@fixture.example`,
    phone: "9999999999",
    addressLine1: "1 Test Road",
    city: "Pune",
    state: "Maharashtra",
    postalCode: "411001",
    subtotalPaise: 100_000,
    totalPaise: 100_000,
  });
  await db.insert(orderItems).values({ orderId: id, productId: order.productId, variantId: order.variantId, productName: "Fixture product", size: "M", quantity: order.quantity, unitPricePaise: 50_000, totalPaise: 50_000 * order.quantity });
  return id;
}

export async function readVariant(variantId: number) {
  const [row] = await getDb().select().from(productVariants).where(eq(productVariants.id, variantId));
  return row;
}

export async function removeFixtures(tag: string) {
  const db = getDb();
  await db.delete(orders).where(like(orders.orderNumber, `FX-${tag}-%`)); // order_items go with them
  await db.delete(products).where(like(products.id, `fx-${tag}-%`)); // variants go with them
}
