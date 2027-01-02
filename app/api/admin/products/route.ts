import { and, desc, eq, ne, sql } from "drizzle-orm";
import { getDb } from "../../../../db";
import { categories, productImages, products, productVariants } from "../../../../db/schema";
import { rejectUnlessAdmin } from "../../../../lib/admin-auth";
import { getAllProducts } from "../../../../lib/catalog";
import { canonicalProductSlug, productSlug } from "../../../../lib/product-slug";
import { notifyRestock } from "../../../../lib/restock";

const allowedStatuses = new Set(["draft", "active", "archived"]);
function affected(result: unknown) { return Number((result as Array<{ affectedRows?: number }>)[0]?.affectedRows ?? 0); }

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
    /** Set only after an explicit inventory edit in Admin. */
    inventoryChanged?: boolean;
    /** Explicit total allocation when changing sized inventory to One size. */
    conversionStock?: number;
    inventoryExpected?: Array<{ id: number; stock: number }>;
    variants?: Array<{ id: number; size?: string; stock: number; active?: boolean }>;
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
  // Drafts can be incomplete, but every saved product needs a name (the create route supplies a placeholder).
  if (!payload.name?.trim()) return Response.json({ error: "Product name is required." }, { status: 400 });

  const pricePaise = Math.round(Number(payload.price) * 100);
  const compareAtPaise = Math.round(Number(payload.compareAt) * 100);
  const packedWeightGrams = Math.floor(Number(payload.packedWeightGrams));
  if (!Number.isFinite(pricePaise) || pricePaise < 0 || pricePaise > 10_000_000) return Response.json({ error: "Enter a valid price" }, { status: 400 });
  if (!Number.isFinite(compareAtPaise) || compareAtPaise < 0 || compareAtPaise > 10_000_000) return Response.json({ error: "Enter a valid compare-at price" }, { status: 400 });
  if (!Number.isFinite(packedWeightGrams) || packedWeightGrams < 0 || packedWeightGrams > 50_000) return Response.json({ error: "Enter a valid packed shipping weight in grams." }, { status: 400 });

  const db = getDb();
  const [existing] = await db.select({ id: products.id, slug: products.slug, primaryImage: products.primaryImage, categoryId: products.categoryId, category: products.category, hasSizes: products.hasSizes }).from(products).where(eq(products.id, payload.id)).limit(1);
  if (!existing) return Response.json({ error: "Product not found" }, { status: 404 });

  const name = payload.name?.trim().slice(0, 120) || "Untitled product";
  // A product's first published URL is permanent. Name edits must not break
  // links already shared with customers.
  const slug = canonicalProductSlug(name, existing.slug, existing.id);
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
    .select({ id: productVariants.id, size: productVariants.size, stock: productVariants.stock, reservedStock: productVariants.reservedStock, active: productVariants.active })
    .from(productVariants)
    .where(eq(productVariants.productId, payload.id));
  const existingVariantMap = new Map(existingVariants.map((variant) => [variant.id, variant]));
  const variantUpdates = (payload.variants ?? []).map((variant) => ({
    id: Number(variant.id),
    size: typeof variant.size === "string" ? variant.size : existingVariantMap.get(Number(variant.id))?.size,
    stock: Math.max(0, Math.min(9999, Math.floor(Number(variant.stock) || 0))),
    active: variant.active !== false,
  }));
  const canInsertConvertedSizes = payload.inventoryChanged && !existing.hasSizes && hasSizes;
  if (variantUpdates.some((variant) => !Number.isInteger(variant.id) || (!existingVariantMap.has(variant.id) && !(canInsertConvertedSizes && variant.id < 0 && ["S", "M", "L", "XL", "XXL", "XXXL", "4XL"].includes(variant.size ?? ""))))) {
    return Response.json({ error: "One of the product variants is invalid." }, { status: 400 });
  }
  if (payload.inventoryChanged && new Set(variantUpdates.map((variant) => variant.size)).size !== variantUpdates.length) return Response.json({ error: "Each size must appear once in the inventory allocation." }, { status: 400 });
  if (payload.inventoryChanged && hasSizes !== existing.hasSizes && variantUpdates.some((variant) => variant.stock > 9999)) return Response.json({ error: "Enter a valid inventory allocation for every size." }, { status: 400 });
  if (payload.inventoryChanged && !hasSizes && existing.hasSizes && (!Number.isInteger(payload.conversionStock) || Number(payload.conversionStock) < 0 || Number(payload.conversionStock) > 9999)) {
    return Response.json({ error: "Enter the total stock allocation before switching to one size." }, { status: 400 });
  }
  if (hasSizes !== existing.hasSizes && !payload.inventoryChanged) return Response.json({ error: "Review and save the inventory allocation before changing size mode." }, { status: 409 });

  const restockedVariantIds = variantUpdates
    .filter((variant) => payload.inventoryChanged && (hasSizes === existing.hasSizes) && (variant.active))
    .filter((variant) => {
      const before = existingVariantMap.get(variant.id)!;
      return before.stock <= 0 && variant.stock > 0 && variant.active;
    })
    .map((variant) => variant.id);

  class InventoryEditConflict extends Error {}
  try { await db.transaction(async (tx) => {
    const [currentProduct] = await tx.select({ hasSizes: products.hasSizes }).from(products).where(eq(products.id, existing.id)).limit(1);
    if (!currentProduct || currentProduct.hasSizes !== existing.hasSizes) throw new InventoryEditConflict("The product inventory changed in another session. Refresh before saving.");
    const currentVariants = await tx.select({ id: productVariants.id, size: productVariants.size, stock: productVariants.stock, reservedStock: productVariants.reservedStock, active: productVariants.active }).from(productVariants).where(eq(productVariants.productId, existing.id));
    if (payload.inventoryChanged) {
      const expected = new Map((payload.inventoryExpected ?? []).map((variant) => [Number(variant.id), Number(variant.stock)]));
      if (expected.size !== currentVariants.length || currentVariants.some((variant) => expected.get(variant.id) !== variant.stock)) throw new InventoryEditConflict("Inventory changed after you opened this product. Refresh and review the latest counts before saving.");
    }
    if (payload.inventoryChanged && hasSizes !== existing.hasSizes && currentVariants.some((variant) => variant.reservedStock > 0)) throw new InventoryEditConflict("A checkout is holding stock for this product. Wait for that checkout to finish before changing size mode.");
    const savedProduct = await tx.update(products).set({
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
    }).where(and(eq(products.id, existing.id), eq(products.hasSizes, existing.hasSizes)));
    if (!affected(savedProduct)) throw new InventoryEditConflict("The product changed in another session. Refresh before saving.");

    if (payload.inventoryChanged && !hasSizes && existing.hasSizes) {
      const oneSizeVariant = currentVariants.find((variant) => variant.size === "One size");
      if (oneSizeVariant) {
        const update = await tx.update(productVariants).set({ stock: Number(payload.conversionStock), active: true }).where(and(eq(productVariants.id, oneSizeVariant.id), eq(productVariants.stock, oneSizeVariant.stock), eq(productVariants.reservedStock, 0)));
        if (!affected(update)) throw new InventoryEditConflict("Stock changed or is reserved by an open checkout. Refresh and review the latest counts.");
      }
      else await tx.insert(productVariants).values({ productId: existing.id, size: "One size", sku: `CAS-${existing.id.slice(0, 6).toUpperCase()}-ONE-SIZE`, stock: Number(payload.conversionStock), active: true });
      for (const variant of currentVariants.filter((item) => item.size !== "One size")) {
        const update = await tx.update(productVariants).set({ active: false }).where(and(eq(productVariants.id, variant.id), eq(productVariants.stock, variant.stock), eq(productVariants.reservedStock, 0)));
        if (!affected(update)) throw new InventoryEditConflict(`Stock for ${variant.size} changed or is reserved by an open checkout.`);
      }
    } else if (payload.inventoryChanged && hasSizes && !existing.hasSizes) {
      const sizes = currentVariants.filter((variant) => variant.size !== "One size");
      const submittedSizes = new Set(variantUpdates.map((variant) => variant.size));
      if (sizes.length === 0) {
        for (const update of variantUpdates) {
          if (!update.size || update.id >= 0) throw new InventoryEditConflict("Set a fresh stock allocation for each new size.");
          await tx.insert(productVariants).values({ productId: existing.id, size: update.size, sku: `CAS-${existing.id.slice(0, 6).toUpperCase()}-${update.size}`, stock: update.stock, active: update.active });
        }
      } else if (sizes.some((variant) => !submittedSizes.has(variant.size))) throw new InventoryEditConflict("Set the stock allocation for every size before saving.");
      for (const variant of sizes) {
        const update = variantUpdates.find((item) => item.size === variant.size)!;
        if (update.stock < variant.reservedStock) throw new InventoryEditConflict(`Stock for ${variant.size} cannot be lower than its reserved quantity.`);
        const saved = await tx.update(productVariants).set({ stock: update.stock, active: update.active }).where(and(eq(productVariants.id, variant.id), eq(productVariants.stock, variant.stock), eq(productVariants.reservedStock, variant.reservedStock)));
        if (!affected(saved)) throw new InventoryEditConflict(`Stock for ${variant.size} changed in another checkout. Refresh and review it.`);
      }
      const oneSizeVariant = currentVariants.find((variant) => variant.size === "One size");
      if (oneSizeVariant) {
        const saved = await tx.update(productVariants).set({ active: false }).where(and(eq(productVariants.id, oneSizeVariant.id), eq(productVariants.stock, oneSizeVariant.stock), eq(productVariants.reservedStock, 0)));
        if (!affected(saved)) throw new InventoryEditConflict("One-size inventory changed or is reserved by an open checkout.");
      }
    } else if (payload.inventoryChanged && hasSizes) {
      for (const update of variantUpdates) {
        const current = currentVariants.find((variant) => variant.id === update.id);
        if (!current || current.size === "One size") continue;
        if (update.stock < current.reservedStock || (!update.active && current.reservedStock > 0)) throw new InventoryEditConflict(`Stock for ${current.size} is reserved by an open checkout.`);
        const saved = await tx.update(productVariants).set({ stock: update.stock, active: update.active }).where(and(eq(productVariants.id, update.id), eq(productVariants.stock, current.stock), eq(productVariants.reservedStock, current.reservedStock), sql`${productVariants.reservedStock} <= ${update.stock}`));
        if (!affected(saved)) throw new InventoryEditConflict(`Stock for ${current.size} changed or is reserved by an open checkout.`);
      }
    } else if (payload.inventoryChanged && !hasSizes) {
      const oneSizeVariant = currentVariants.find((variant) => variant.size === "One size");
      const oneSizeUpdate = variantUpdates.find((variant) => variant.id === oneSizeVariant?.id);
      if (oneSizeVariant && oneSizeUpdate) {
        if (oneSizeUpdate.stock < oneSizeVariant.reservedStock) throw new InventoryEditConflict("Stock cannot be lower than the quantity reserved by an open checkout.");
        const saved = await tx.update(productVariants).set({ stock: oneSizeUpdate.stock, active: true }).where(and(eq(productVariants.id, oneSizeVariant.id), eq(productVariants.stock, oneSizeVariant.stock), eq(productVariants.reservedStock, oneSizeVariant.reservedStock), sql`${productVariants.reservedStock} <= ${oneSizeUpdate.stock}`));
        if (!affected(saved)) throw new InventoryEditConflict("Stock changed or is reserved by an open checkout.");
      }
    }

    await tx.delete(productImages).where(eq(productImages.productId, existing.id));
    if (images.length) {
      const alt = payload.name?.trim().slice(0, 120) || "Product image";
      await tx.insert(productImages).values(images.map((url, position) => ({ productId: existing.id, url, alt: `${alt}, view ${position + 1}`, position })));
    }
  }); } catch (error) {
    if (error instanceof InventoryEditConflict) return Response.json({ error: error.message }, { status: 409 });
    throw error;
  }
  await notifyRestock(restockedVariantIds);
  const savedVariants = await db.select({ id: productVariants.id, size: productVariants.size, sku: productVariants.sku, stock: productVariants.stock, reservedStock: productVariants.reservedStock, active: productVariants.active }).from(productVariants).where(eq(productVariants.productId, existing.id)).orderBy(productVariants.id);
  const visibleVariants = savedVariants.map((variant) => ({ ...variant, availableStock: Math.max(0, variant.stock - variant.reservedStock) }));
  return Response.json({ ok: true, slug, variants: visibleVariants });
}
