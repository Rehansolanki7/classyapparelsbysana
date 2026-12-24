import { and, desc, eq, ne, sql } from "drizzle-orm";
import { getDb } from "../../../../db";
import { categories, productImages, products, productVariants } from "../../../../db/schema";
import { rejectUnlessAdmin } from "../../../../lib/admin-auth";
import { getAllProducts } from "../../../../lib/catalog";
import { productSlug } from "../../../../lib/product-slug";
import { saveVariantEdit } from "../../../../lib/orders";
import { notifyRestock } from "../../../../lib/restock";

const allowedStatuses = new Set(["draft", "active", "archived"]);

/** Thrown inside the save transaction so every change in it is rolled back. */
class StockChanged extends Error {}

function safeImages(values: Array<string | undefined> | undefined) {
  const images = (values ?? []).filter((value): value is string => typeof value === "string" && (/^\/(media|uploads|products)\//.test(value)));
  return [...new Set(images)].slice(0, 12);
}

export async function GET(request: Request) {
  const rejected = await rejectUnlessAdmin(request);
  if (rejected) return rejected;
  return Response.json({ products: await getAllProducts() });
}

export async function POST(request: Request) {
  const rejected = await rejectUnlessAdmin(request);
  if (rejected) return rejected;

  const payload = (await request.json()) as { name?: string; imageUrl?: string; hasSizes?: boolean };
  const name = payload.name?.trim().slice(0, 120) || "Untitled product";
  const id = crypto.randomUUID();
  const imageUrl = payload.imageUrl?.startsWith("/") ? payload.imageUrl : "";
  const db = getDb();
  const baseSlug = productSlug(name) || `product-${id.slice(0, 6)}`;
  const [conflict] = await db.select({ id: products.id }).from(products).where(eq(products.slug, baseSlug)).limit(1);
  const slug = conflict ? `${baseSlug}-${id.slice(0, 6)}` : baseSlug;
  const [lastProduct] = await db.select({ sortOrder: products.sortOrder }).from(products).orderBy(desc(products.sortOrder), desc(products.createdAt)).limit(1);

  await db.transaction(async (tx) => {
    await tx.insert(products).values({
      id,
      slug,
      name,
      subtitle: "New draft",
      status: "draft",
      sortOrder: (lastProduct?.sortOrder ?? -1) + 1,
      primaryImage: imageUrl,
      hasSizes: payload.hasSizes !== false,
    });
    if (imageUrl) {
      await tx.insert(productImages).values({ productId: id, url: imageUrl, alt: name, position: 0 });
    }
    const sizes = payload.hasSizes === false ? ["One size"] : ["S", "M", "L", "XL", "XXL", "XXXL", "4XL"];
    await tx.insert(productVariants).values(
      sizes.map((size) => ({
        productId: id,
        size,
        sku: `CAS-${id.slice(0, 6).toUpperCase()}-${size}`,
        stock: 0,
      })),
    );
  });
  return Response.json({ productId: id }, { status: 201 });
}

export async function PATCH(request: Request) {
  const rejected = await rejectUnlessAdmin(request);
  if (rejected) return rejected;

  const payload = (await request.json()) as {
    action?: "reorder";
    orderedIds?: string[];
    id?: string;
    name?: string;
    subtitle?: string;
    description?: string;
    price?: number;
    compareAt?: number;
    status?: "draft" | "active" | "archived";
    featured?: boolean;
    hasSizes?: boolean;
    color?: string;
    fabric?: string;
    includes?: string;
    care?: string;
    categoryId?: string | null;
    packedWeightGrams?: number;
    primaryImage?: string;
    images?: string[];
    variants?: Array<{ id: number; stock: number; active?: boolean; /** The stock the form showed when it was opened. */ expectedStock?: number }>;
  };
  if (payload.action === "reorder") {
    const rawOrderedIds = Array.isArray(payload.orderedIds) ? payload.orderedIds : [];
    if (!rawOrderedIds.length || rawOrderedIds.some((id) => typeof id !== "string" || !id.length)) return Response.json({ error: "Choose each product exactly once." }, { status: 400 });
    const orderedIds = rawOrderedIds as string[];
    const uniqueIds = new Set(orderedIds);
    if (!orderedIds.length || uniqueIds.size !== orderedIds.length) return Response.json({ error: "Choose each product exactly once." }, { status: 400 });
    const db = getDb();
    const rows = await db.select({ id: products.id }).from(products);
    const knownIds = new Set(rows.map((row) => row.id));
    if (rows.length !== orderedIds.length || orderedIds.some((id) => !knownIds.has(id))) return Response.json({ error: "The product list changed. Refresh and try again." }, { status: 409 });
    await db.transaction(async (tx) => {
      for (const [sortOrder, id] of orderedIds.entries()) {
        await tx.update(products).set({ sortOrder }).where(eq(products.id, id));
      }
    });
    return Response.json({ ok: true, orderedIds });
  }
  if (!payload.id) return Response.json({ error: "Product id is required" }, { status: 400 });
  if (payload.status && !allowedStatuses.has(payload.status)) return Response.json({ error: "Invalid status" }, { status: 400 });

  const pricePaise = Math.round(Number(payload.price) * 100);
  const compareAtPaise = Math.round(Number(payload.compareAt) * 100);
  const packedWeightGrams = Math.floor(Number(payload.packedWeightGrams));
  if (!Number.isFinite(pricePaise) || pricePaise < 0 || pricePaise > 10_000_000) return Response.json({ error: "Enter a valid price" }, { status: 400 });
  if (!Number.isFinite(compareAtPaise) || compareAtPaise < 0 || compareAtPaise > 10_000_000) return Response.json({ error: "Enter a valid compare-at price" }, { status: 400 });
  if (!Number.isFinite(packedWeightGrams) || packedWeightGrams < 0 || packedWeightGrams > 50_000) return Response.json({ error: "Enter a valid packed shipping weight in grams." }, { status: 400 });

  const db = getDb();
  const [existing] = await db.select({ id: products.id, primaryImage: products.primaryImage, categoryId: products.categoryId, category: products.category, hasSizes: products.hasSizes }).from(products).where(eq(products.id, payload.id)).limit(1);
  if (!existing) return Response.json({ error: "Product not found" }, { status: 404 });

  const name = payload.name?.trim().slice(0, 120) || "Untitled product";
  const baseSlug = productSlug(name) || `product-${existing.id.slice(0, 6)}`;
  const [slugConflict] = await db.select({ id: products.id }).from(products).where(and(eq(products.slug, baseSlug), ne(products.id, existing.id))).limit(1);
  const slug = slugConflict ? `${baseSlug}-${existing.id.slice(0, 6)}` : baseSlug;
  const images = payload.images ? safeImages(payload.images) : safeImages([payload.primaryImage ?? existing.primaryImage]);
  const primaryImage = images[0] ?? "";
  const categoryId = payload.categoryId === undefined ? existing.categoryId : typeof payload.categoryId === "string" && payload.categoryId.trim() ? payload.categoryId.trim() : null;
  const hasSizes = payload.hasSizes === undefined ? existing.hasSizes : payload.hasSizes;
  const [category] = categoryId ? await db.select().from(categories).where(eq(categories.id, categoryId)).limit(1) : [];
  if (categoryId && !category) return Response.json({ error: "Choose a valid product category." }, { status: 400 });
  if (payload.status === "active" && pricePaise <= 0) return Response.json({ error: "An active product needs a price greater than zero." }, { status: 400 });
  if (payload.status === "active" && !primaryImage) return Response.json({ error: "Add at least one product image before publishing." }, { status: 400 });
  if (payload.status === "active" && packedWeightGrams <= 0) return Response.json({ error: "Add the accurate packed shipping weight before publishing this product." }, { status: 400 });
  if (payload.status === "active" && (!categoryId || !category?.active)) return Response.json({ error: "Choose an active category before publishing this product." }, { status: 400 });

  const existingVariants = await db
    .select({ id: productVariants.id, size: productVariants.size, stock: productVariants.stock, active: productVariants.active })
    .from(productVariants)
    .where(eq(productVariants.productId, payload.id));
  const existingVariantMap = new Map(existingVariants.map((variant) => [variant.id, variant]));
  const variantUpdates = (payload.variants ?? []).map((variant) => ({
    id: Number(variant.id),
    stock: Math.max(0, Math.min(9999, Math.floor(Number(variant.stock) || 0))),
    active: variant.active !== false,
    expectedStock: typeof variant.expectedStock === "number" && Number.isInteger(variant.expectedStock) ? variant.expectedStock : undefined,
  }));
  if (variantUpdates.some((variant) => !Number.isInteger(variant.id) || !existingVariantMap.has(variant.id))) {
    return Response.json({ error: "One of the product variants is invalid." }, { status: 400 });
  }
  const oneSizeStock = Math.max(0, Math.min(9999, Math.floor(Number(variantUpdates[0]?.stock) || 0)));

  const restockedVariantIds = variantUpdates
    .filter((variant) => {
      const before = existingVariantMap.get(variant.id)!;
      // An unedited stock number is not a restock, even if sales have since emptied the shelf.
      const stockEdited = variant.expectedStock === undefined || variant.stock !== variant.expectedStock;
      return stockEdited && before.stock <= 0 && variant.stock > 0 && variant.active;
    })
    .map((variant) => variant.id);

  const stockConflict = await db.transaction(async (tx) => {
    await tx.update(products).set({
      name,
      slug,
      subtitle: payload.subtitle?.trim().slice(0, 120) || "",
      description: payload.description?.trim().slice(0, 3000) || "",
      pricePaise,
      compareAtPaise,
      categoryId,
      category: category?.name ?? existing.category,
      status: payload.status ?? "draft",
      featured: Boolean(payload.featured),
      hasSizes,
      color: payload.color?.trim().slice(0, 80) || "",
      fabric: payload.fabric?.trim().slice(0, 160) || "",
      includes: payload.includes?.trim().slice(0, 300) || "",
      care: payload.care?.trim().slice(0, 500) || "",
      packedWeightGrams,
      primaryImage,
      updatedAt: sql`CURRENT_TIMESTAMP`,
    }).where(eq(products.id, existing.id));

    if (!hasSizes) {
      const oneSizeVariant = existingVariants.find((variant) => variant.size === "One size");
      if (oneSizeVariant) {
        const submitted = variantUpdates.find((variant) => variant.id === oneSizeVariant.id);
        const saved = await saveVariantEdit(tx, { id: oneSizeVariant.id, productId: existing.id, stock: oneSizeStock, active: true, expectedStock: submitted?.expectedStock });
        if (!saved) throw new StockChanged();
      } else {
        await tx.insert(productVariants).values({ productId: existing.id, size: "One size", sku: `CAS-${existing.id.slice(0, 6).toUpperCase()}-ONE-SIZE`, stock: oneSizeStock, active: true });
      }
      await tx.update(productVariants).set({ active: false }).where(and(eq(productVariants.productId, existing.id), ne(productVariants.size, "One size")));
    } else {
      if (!existing.hasSizes) {
        await tx.update(productVariants).set({ active: true }).where(and(eq(productVariants.productId, existing.id), ne(productVariants.size, "One size")));
        await tx.update(productVariants).set({ active: false }).where(and(eq(productVariants.productId, existing.id), eq(productVariants.size, "One size")));
      }
      for (const variant of variantUpdates) {
        if (existingVariantMap.get(variant.id)?.size === "One size") continue;
        if (!(await saveVariantEdit(tx, { ...variant, productId: existing.id }))) throw new StockChanged();
      }
    }

    await tx.delete(productImages).where(eq(productImages.productId, existing.id));
    if (images.length) {
      const alt = payload.name?.trim().slice(0, 120) || "Product image";
      await tx.insert(productImages).values(images.map((url, position) => ({ productId: existing.id, url, alt: `${alt}, view ${position + 1}`, position })));
    }
  }).then(() => false, (error: unknown) => {
    if (error instanceof StockChanged) return true;
    throw error;
  });
  if (stockConflict) {
    return Response.json({ error: "Stock changed since you opened this product (a sale or another edit). Nothing was saved. Reload the page and enter the stock again." }, { status: 409 });
  }
  await notifyRestock(restockedVariantIds);
  const savedVariants = await db.select({ id: productVariants.id, size: productVariants.size, sku: productVariants.sku, stock: productVariants.stock, active: productVariants.active }).from(productVariants).where(eq(productVariants.productId, existing.id)).orderBy(productVariants.id);
  const visibleVariants = hasSizes ? savedVariants.filter((variant) => variant.size !== "One size" || variant.active) : savedVariants.filter((variant) => variant.size === "One size");
  return Response.json({ ok: true, slug, variants: visibleVariants });
}
