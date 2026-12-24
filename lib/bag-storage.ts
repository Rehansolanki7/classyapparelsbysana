// Shared browser storage for the shopping bag. The shop drawer and product pages both read and write here,
// so a piece added on a product page appears in the same bag.
export type BagItem = { productId: string; size: string; quantity: number };

export const BAG_KEY = "classy-apparels-bag-v1";
export const BAG_COOKIE = "classy_apparels_bag";
export const BAG_LIMIT = 10;

export function readStoredBag(): BagItem[] {
  const local = window.localStorage.getItem(BAG_KEY);
  const cookie = document.cookie.split("; ").find((item) => item.startsWith(`${BAG_COOKIE}=`))?.slice(BAG_COOKIE.length + 1);
  const parsed: unknown = JSON.parse(local || (cookie ? decodeURIComponent(cookie) : "[]"));
  return Array.isArray(parsed) ? (parsed as BagItem[]) : [];
}

export function writeStoredBag(items: BagItem[]) {
  const serialized = JSON.stringify(items.slice(0, BAG_LIMIT));
  try { window.localStorage.setItem(BAG_KEY, serialized); } catch { /* Cookie backup remains available. */ }
  document.cookie = `${BAG_COOKIE}=${encodeURIComponent(serialized)}; path=/; max-age=2592000; samesite=lax`;
}
