import { cache } from "react";
import { and, asc, eq, inArray, like, or, type SQL } from "drizzle-orm";
import { getDb } from "../db";
import { categories, productImages, products, productVariants } from "../db/schema";
import { categorySlug, type ManagedCategory } from "./categories";
import { canonicalProductSlug } from "./product-slug";

export type CatalogVariant = {
  id: number;
  size: string;
  sku: string;
  /** Physical units held in inventory. Admin edits this count. */
  stock: number;
  /** Physical units not currently reserved by an open checkout. */
  availableStock: number;
  reservedStock: number;
  active: boolean;
};

export type CatalogProduct = {
  id: string;
  createdAt: string;
  sortOrder: number;
  slug: string;
  name: string;
  eyebrow: string;
  price: number;
  compareAt: number;
  badge: string;
  description: string;
  categoryId: string | null;
  category: string;
  categorySlug: string;
  includes: string;
  color: string;
  fabric: string;
  care: string;
  packedWeightGrams: number;
  status: "draft" | "active" | "archived";
  featured: boolean;
  hasSizes: boolean;
  deliveryEstimate: string;
  source: "manual" | "instagram";
  images: string[];
  variants: CatalogVariant[];
};

export const FALLBACK_PRODUCT: CatalogProduct = {
  id: "sea-mist-set",
  createdAt: "2025-01-01 00:00:00",
  sortOrder: 0,
  slug: "sea-mist-3-piece-suit-set",
  name: "Sea Mist 3-Piece Suit Set",
  eyebrow: "The first Sana edit",
  price: 2499,
  compareAt: 2899,
  badge: "New drop",
  description:
    "A soft aqua three-piece set with whimsical florals, appliqué details and a statement printed dupatta. Easy to dress up, effortless to live in.",
  categoryId: "category-3-piece-sets",
  category: "3-piece sets",
  categorySlug: "3-piece-sets",
  includes: "Kurta, trousers and printed dupatta",
  color: "Aqua",
  fabric: "",
  care: "Gentle hand wash separately in cold water. Dry in shade.",
  // The starter set weighs approximately 780 g including packaging. Production
  // products should still be checked and adjusted in Admin when needed.
  packedWeightGrams: 780,
  status: "active",
  featured: true,
  hasSizes: true,
  deliveryEstimate: "",
  source: "manual",
  images: [
    "/products/sea-mist-01.webp",
    "/products/sea-mist-02.webp",
    "/products/sea-mist-03.webp",
    "/products/sea-mist-04.webp",
    "/products/sea-mist-05.webp",
    "/products/sea-mist-06.webp",
    "/products/sea-mist-07.webp",
  ],
  variants: ["S", "M", "L", "XL", "XXL", "XXXL", "4XL"].map((size, index) => ({
    id: index + 1,
    size,
    sku: `CAS-SEA-${size}`,
    stock: [3, 5, 5, 4, 3, 2, 1][index],
    availableStock: [3, 5, 5, 4, 3, 2, 1][index],
    reservedStock: 0,
    active: true,
  })),
};

function fallbackAllowed() {
  return process.env.NODE_ENV !== "production" || process.env.ALLOW_CATALOG_FALLBACK === "true";
}

function mapProduct(
  row: typeof products.$inferSelect,
  images: Array<typeof productImages.$inferSelect>,
  variants: Array<typeof productVariants.$inferSelect>,
  managedCategory?: ManagedCategory,
): CatalogProduct {
  const category = managedCategory?.name || row.category || "Uncategorised";
  return {
    id: row.id,
    createdAt: row.createdAt,
    sortOrder: row.sortOrder,
    slug: canonicalProductSlug(row.name, row.slug, row.id),
    name: row.name,
    eyebrow: row.subtitle,
    price: row.pricePaise / 100,
    compareAt: (row.compareAtPaise ?? row.pricePaise) / 100,
    badge: row.status === "active" ? "New drop" : row.status,
    description: row.description,
    categoryId: managedCategory?.id ?? row.categoryId,
    category,
    categorySlug: managedCategory?.slug ?? categorySlug(category),
    includes: row.includes,
    color: row.color,
    fabric: row.fabric,
    care: row.care,
    packedWeightGrams: row.packedWeightGrams,
    status: row.status,
    featured: row.featured,
    hasSizes: row.hasSizes,
    deliveryEstimate: managedCategory?.deliveryEstimate ?? "",
    source: row.source,
    images: images.length ? images.map((image) => image.url) : [row.primaryImage].filter(Boolean),
    // Keep inactive historical sizes in Admin data so an explicit size-mode
    // conversion can review and reuse them. Storefront views select only
    // active variants and hide this history naturally.
    variants: variants.map((variant) => ({
      id: variant.id,
      size: variant.size,
      sku: variant.sku,
      stock: variant.stock,
      availableStock: Math.max(0, variant.stock - variant.reservedStock),
      reservedStock: variant.reservedStock,
      active: variant.active,
    })),
  };
}

export async function getFeaturedProduct(): Promise<CatalogProduct> {
  try {
    const db = getDb();
    const [row] = await db
      .select()
      .from(products)
      .where(and(eq(products.status, "active"), eq(products.featured, true)))
      .limit(1);
    if (!row) {
      if (fallbackAllowed()) return FALLBACK_PRODUCT;
      throw new Error("No active featured product is configured");
    }
    const [images, variants, categoryRows] = await Promise.all([
      db.select().from(productImages).where(eq(productImages.productId, row.id)).orderBy(asc(productImages.position)),
      db.select().from(productVariants).where(eq(productVariants.productId, row.id)).orderBy(asc(productVariants.id)),
      row.categoryId ? db.select().from(categories).where(eq(categories.id, row.categoryId)).limit(1) : Promise.resolve([]),
    ]);
    return mapProduct(row, images, variants, categoryRows[0]);
  } catch (error) {
    if (fallbackAllowed()) return FALLBACK_PRODUCT;
    throw error;
  }
}

function byProduct<T extends { productId: string }>(rows: T[]) {
  const result = new Map<string, T[]>();
  for (const row of rows) {
    const group = result.get(row.productId) ?? [];
    group.push(row);
    result.set(row.productId, group);
  }
  return result;
}

// One query per table. Keep the original ordering within each product.
async function readCatalogue(condition?: SQL): Promise<CatalogProduct[]> {
  const db = getDb();
  const rows = await db.select().from(products).where(condition).orderBy(asc(products.sortOrder), asc(products.createdAt));
  if (!rows.length) return [];
  const ids = rows.map(row => row.id);
  const [images, variants, categoryRows] = await Promise.all([
    db.select().from(productImages).where(inArray(productImages.productId, ids)).orderBy(asc(productImages.position)),
    db.select().from(productVariants).where(inArray(productVariants.productId, ids)).orderBy(asc(productVariants.id)),
    db.select().from(categories),
  ]);
  const imagesById = byProduct(images);
  const variantsById = byProduct(variants);
  const categoriesById = new Map(categoryRows.map(row => [row.id, row]));
  return rows.map(row => mapProduct(row, imagesById.get(row.id) ?? [], variantsById.get(row.id) ?? [],
    row.categoryId ? categoriesById.get(row.categoryId) : undefined));
}

export async function getAllProducts(ids?: string[]): Promise<CatalogProduct[]> {
  if (ids && !ids.length) return [];
  try {
    const result = await readCatalogue(ids ? inArray(products.id, ids) : undefined);
    if (result.length || !fallbackAllowed()) return result;
  } catch (error) {
    if (!fallbackAllowed()) throw error;
  }
  return !ids || ids.includes(FALLBACK_PRODUCT.id) ? [FALLBACK_PRODUCT] : [];
}

// Request-local memoization shares the lookup with generateMetadata.
export const getProductBySlug = cache(async (slug: string): Promise<CatalogProduct | null> => {
  const prefix = slug.match(/-([a-f0-9]{6})$/i)?.[1]?.toLowerCase();
  try {
    const active = eq(products.status, "active");
    const matches = await readCatalogue(and(active, or(eq(products.slug, slug), prefix ? like(products.id, prefix + "%") : undefined)));
    const exact = matches.find(product => product.slug === slug);
    if (exact) return exact;
    // Only old autogenerated draft URLs can have a different canonical slug.
    const legacy = await readCatalogue(and(active, like(products.slug, "untitled-product-%")));
    const match = legacy.find(product => product.slug === slug) ?? matches.find(product => prefix && product.id.toLowerCase().startsWith(prefix));
    if (match) return match;
  } catch (error) {
    if (!fallbackAllowed()) throw error;
  }
  return fallbackAllowed() && slug === FALLBACK_PRODUCT.slug ? FALLBACK_PRODUCT : null;
});

/** Customer-facing catalog data uses units that are not already held by checkout. */
export function forStorefront(product: CatalogProduct): CatalogProduct {
  return {
    ...product,
    variants: product.variants
      .filter((variant) => variant.active && (product.hasSizes ? variant.size !== "One size" : variant.size === "One size"))
      .map((variant) => ({ ...variant, stock: variant.availableStock })),
  };
}

export async function getStorefrontProducts(ids?: string[]): Promise<CatalogProduct[]> {
  return (await getAllProducts(ids)).map(forStorefront);
}

export async function getStorefrontProductBySlug(slug: string): Promise<CatalogProduct | null> {
  const product = await getProductBySlug(slug);
  return product ? forStorefront(product) : null;
}
