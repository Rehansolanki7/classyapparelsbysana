import { and, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { productVariants, products, restockSubscriptions } from "../../../db/schema";
import { normalizeEmail } from "../../../lib/auth";
import { checkRateLimit, clientAddress, rateLimitResponse } from "../../../lib/rate-limit";
import { rejectCrossSite } from "../../../lib/security";

export async function POST(request: Request) {
  const rejected = rejectCrossSite(request);
  if (rejected) return rejected;
  const rate = checkRateLimit(`restock:${clientAddress(request)}`, 10, 15 * 60 * 1000, 30 * 60 * 1000);
  if (!rate.allowed) return rateLimitResponse(rate.retryAfterSeconds);

  let payload: { email?: string; productId?: string; variantId?: number | null };
  try {
    payload = await request.json() as typeof payload;
  } catch {
    return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (!payload || typeof payload.email !== "string" || typeof payload.productId !== "string") {
    return Response.json({ error: "Choose a size and enter a valid email address." }, { status: 400 });
  }
  const email = normalizeEmail(payload.email);
  const productId = payload.productId;
  const variantId = Number(payload.variantId);
  if (email.length > 180 || productId.length > 36 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !productId || !Number.isInteger(variantId) || variantId <= 0) {
    return Response.json({ error: "Choose a size and enter a valid email address." }, { status: 400 });
  }

  try {
    return await getDb().transaction(async (tx) => {
      // Serialize with inventory changes. Only a new sell-out can renew a delivered alert.
      const [variant] = await tx
        .select({ stock: productVariants.stock, reserved: productVariants.reservedStock, size: productVariants.size, hasSizes: products.hasSizes })
        .from(productVariants)
        .innerJoin(products, eq(products.id, productVariants.productId))
        .where(and(eq(productVariants.id, variantId), eq(productVariants.productId, productId), eq(productVariants.active, true), eq(products.status, "active")))
        .limit(1).for("update");
      if (!variant || variant.hasSizes === (variant.size === "One size")) {
        return Response.json({ error: "That product size is no longer available." }, { status: 404 });
      }
      if (variant.stock > variant.reserved) {
        return Response.json({ error: "This size is back in stock. Refresh to add it to your bag." }, { status: 409 });
      }

      await tx.insert(restockSubscriptions).values({ id: crypto.randomUUID(), email, productId, variantId }).onDuplicateKeyUpdate({ set: { notifiedAt: null } });
      return Response.json({ ok: true });
    });
  } catch {
    return Response.json({ error: "We could not save this request. Please try again." }, { status: 503 });
  }
}
