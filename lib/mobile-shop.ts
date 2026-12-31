const COLOUR_NAMES = ["black", "white", "red", "blue", "green", "yellow", "pink", "purple", "orange", "brown", "beige", "cream", "gold", "silver", "grey", "gray", "maroon", "navy", "teal", "olive", "aqua", "turquoise", "lilac", "lavender", "peach", "mint", "wine", "ivory", "coral", "mustard", "rust", "charcoal", "multi", "multicolour", "multicolor"];

export function normalizeBaseColour(value: string): string {
  const normalized = value.normalize("NFKC").toLocaleLowerCase("en").replace(/[^a-z]+/g, " ").trim();
  return normalized.split(" ").find(word => COLOUR_NAMES.includes(word)) ?? "";
}

export function safeShopReturnTo(value: string | null | undefined): string {
  if (!value || !value.startsWith("/shop") || value.startsWith("//") || value.includes("\\")) return "/shop";
  try { const url = new URL(value, "https://classyapparelsbysana.com"); return url.origin === "https://classyapparelsbysana.com" && url.pathname === "/shop" ? `${url.pathname}${url.search}` : "/shop"; }
  catch { return "/shop"; }
}

export function hasAvailableSize(variants: Array<{ size: string; active: boolean; stock: number }>, requestedSize: string): boolean {
  return variants.some((variant) => variant.active && variant.stock > 0 && variant.size === requestedSize);
}
