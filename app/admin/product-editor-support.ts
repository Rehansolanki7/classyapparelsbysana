import type { CatalogProduct, CatalogVariant } from "../../lib/catalog";

export type ProductField = "name" | "price" | "compareAt" | "categoryId" | "packedWeightGrams" | "images" | "hasSizes" | "status";
export type ProductFieldErrors = Partial<Record<ProductField, string>>;
export type ProductEditorSection = "details" | "photos" | "inventory" | "visibility";

export const productEditorSections: { id: ProductEditorSection; label: string }[] = [
  { id: "details", label: "Details & pricing" },
  { id: "photos", label: "Photos" },
  { id: "inventory", label: "Sizes & stock" },
  { id: "visibility", label: "Visibility" },
];

const errorTargets: Record<ProductField, { section: ProductEditorSection; id: string }> = {
  name: { section: "details", id: "product-editor-name" },
  categoryId: { section: "details", id: "product-editor-category" },
  price: { section: "details", id: "product-editor-price" },
  compareAt: { section: "details", id: "product-editor-compare-at" },
  packedWeightGrams: { section: "details", id: "product-editor-weight" },
  images: { section: "photos", id: "product-editor-images" },
  hasSizes: { section: "inventory", id: "product-editor-inventory-error" },
  status: { section: "visibility", id: "product-editor-visibility" },
};

export function productEditorErrorTarget(field: ProductField) {
  return errorTargets[field];
}

export function productErrorsFromServer(message: string): ProductFieldErrors {
  const normalized = message.toLowerCase();
  if (normalized.includes("name")) return { name: message };
  if (normalized.includes("compare-at")) return { compareAt: message };
  if (normalized.includes("price")) return { price: message };
  if (normalized.includes("image") || normalized.includes("photo")) return { images: message };
  if (normalized.includes("weight")) return { packedWeightGrams: message };
  if (normalized.includes("categor")) return { categoryId: message };
  if (/inventory|stock|size mode|variants|each size/.test(normalized)) return { hasSizes: message };
  if (normalized.includes("invalid status")) return { status: message };
  return {};
}

export function productInventorySnapshot(product: CatalogProduct | undefined) {
  return {
    expected: product?.variants.map(({ id, stock }) => ({ id, stock })) ?? [],
    conversionStock: product?.variants
      .filter((variant) => variant.active && (product.hasSizes ? variant.size !== "One size" : variant.size === "One size"))
      .reduce((sum, variant) => sum + variant.stock, 0) ?? 0,
  };
}

/** Same-mode free-size saves use the actual One size variant; a conversion uses conversionStock instead. */
export function updateFreeSizeStock(variants: CatalogVariant[], stock: number, originalHasSizes: boolean) {
  if (originalHasSizes) return variants;
  return variants.map((variant) => variant.size === "One size" ? { ...variant, stock } : variant);
}
