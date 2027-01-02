const COLOUR_NAMES = ["black", "white", "red", "blue", "green", "yellow", "pink", "purple", "orange", "brown", "beige", "cream", "gold", "silver", "grey", "gray", "maroon", "navy", "teal", "olive", "aqua", "turquoise", "lilac", "lavender", "peach", "mint", "wine", "ivory", "coral", "mustard", "rust", "charcoal", "multi", "multicolour", "multicolor"];

export function normalizeBaseColour(value: string): string {
  const normalized = value.normalize("NFKC").toLocaleLowerCase("en").replace(/[^a-z]+/g, " ").trim();
  return normalized.split(" ").find(word => COLOUR_NAMES.includes(word)) ?? "";
}

export function shopColourFilter(value: string | null, colours: string[]): string {
  const colour = normalizeBaseColour(value ?? "");
  return colours.includes(colour) ? colour : "all";
}

export function safeShopReturnTo(input: string | string[] | null | undefined): string {
  const value = Array.isArray(input) ? input[0] : input;
  if (!value?.startsWith("/shop") || value.includes("\\")) return "/shop";
  try {
    const url = new URL(value, "https://classyapparelsbysana.com");
    return url.origin === "https://classyapparelsbysana.com" && (url.pathname === "/shop" || url.pathname === "/shop/")
      ? `/shop${url.search}`
      : "/shop";
  } catch { return "/shop"; }
}

export function shopProductHref(slug: string, returnTo: string): string {
  const path = `/products/${slug}`;
  return returnTo === "/shop" ? path : `${path}?returnTo=${encodeURIComponent(returnTo)}`;
}

export function hasAvailableSize(variants: Array<{ size: string; active: boolean; stock: number }>, requestedSize: string): boolean {
  return variants.some((variant) => variant.active && variant.stock > 0 && variant.size === requestedSize);
}

export function gallerySwipeStep(dx: number, dy: number) {
  if (Math.abs(dx) <= 40 || Math.abs(dx) <= Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

// Keep the same photo when the catalogue reorders it, or use the new first photo.
export function galleryImageIndex(images: readonly string[], selectedPhoto: string | null) {
  return selectedPhoto === null ? 0 : Math.max(0, images.indexOf(selectedPhoto));
}
