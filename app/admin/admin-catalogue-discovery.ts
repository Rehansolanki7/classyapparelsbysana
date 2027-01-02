import type { CatalogProduct } from "../../lib/catalog";
import { normalizeCatalogText } from "../../lib/catalog-search";

export const LOW_STOCK_THRESHOLD = 5;

export const PRODUCT_DISCOVERY_FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Live" },
  { value: "draft", label: "Draft" },
  { value: "archived", label: "Archived" },
  { value: "low_stock", label: "Low stock" },
  { value: "missing_weight", label: "Missing weight" },
] as const;

export type ProductDiscoveryFilter = typeof PRODUCT_DISCOVERY_FILTERS[number]["value"];

export function activePhysicalStock(product: Pick<CatalogProduct, "variants">) {
  return product.variants.reduce((sum, variant) => sum + (variant.active ? variant.stock : 0), 0);
}

export function isLowStockProduct(product: CatalogProduct) {
  return product.status === "active" && activePhysicalStock(product) < LOW_STOCK_THRESHOLD;
}

export function isMissingWeightProduct(product: CatalogProduct) {
  return product.status === "active" && product.packedWeightGrams <= 0;
}

export function filterAdminProducts(products: CatalogProduct[], filter: ProductDiscoveryFilter, search: string) {
  const query = normalizeCatalogText(search);
  return products.filter((product) => {
    const matchesFilter = filter === "all" ||
      (filter === "low_stock" ? isLowStockProduct(product) :
        filter === "missing_weight" ? isMissingWeightProduct(product) : product.status === filter);
    return matchesFilter && (!query || [product.name, product.category].some((value) => normalizeCatalogText(value).includes(query)));
  });
}
