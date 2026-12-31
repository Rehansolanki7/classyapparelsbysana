// Shared browser storage for the shopping bag. The shop drawer and product pages both read and write here,
// so a piece added on a product page appears in the same bag.
export type BagItem = { productId: string; size: string; quantity: number };

export const BAG_KEY = "classy-apparels-bag-v1";
export const BAG_COOKIE = "classy_apparels_bag";
export const BAG_LIMIT = 10;

function parseBag(serialized: string | null): BagItem[] | null {
  if (!serialized) return null;
  try {
    const parsed: unknown = JSON.parse(serialized);
    if (!Array.isArray(parsed)) return null;
    return parsed.slice(0, BAG_LIMIT).flatMap((value): BagItem[] => {
      if (!value || typeof value !== "object") return [];
      const item = value as Partial<BagItem>;
      if (typeof item.productId !== "string" || typeof item.size !== "string") return [];
      const quantity = Number(item.quantity);
      if (!Number.isFinite(quantity) || quantity < 1) return [];
      return [{ productId: item.productId, size: item.size, quantity: Math.min(5, Math.floor(quantity)) }];
    });
  } catch {
    return null;
  }
}

export function readStoredBag(): BagItem[] {
  let local: string | null = null;
  try { local = window.localStorage.getItem(BAG_KEY); } catch { /* Cookie can still restore the bag. */ }
  const localBag = parseBag(local);
  if (localBag) return localBag;
  let cookie: string | null = null;
  try {
    const value = document.cookie.split("; ").find((item) => item.startsWith(`${BAG_COOKIE}=`))?.slice(BAG_COOKIE.length + 1);
    cookie = value ? decodeURIComponent(value) : null;
  } catch { /* Storage is optional; an unreadable cookie means an empty bag. */ }
  return parseBag(cookie) ?? [];
}

export function writeStoredBag(items: BagItem[]): boolean {
  const serialized = JSON.stringify(items.slice(0, BAG_LIMIT));
  let wrote = false;
  try { window.localStorage.setItem(BAG_KEY, serialized); wrote = true; } catch { /* Cookie backup remains available. */ }
  try {
    document.cookie = `${BAG_COOKIE}=${encodeURIComponent(serialized)}; path=/; max-age=2592000; samesite=lax`;
    wrote = true;
  } catch { /* Payment confirmation must not depend on optional browser storage. */ }
  return wrote;
}

export function addBagQuantity(items: BagItem[], addition: BagItem, stock = 5): { items: BagItem[]; added: number; reason?: "bag-full" | "quantity-limit" } {
  const index = items.findIndex((item) => item.productId === addition.productId && item.size === addition.size);
  if (index < 0 && items.length >= BAG_LIMIT) return { items, added: 0, reason: "bag-full" };
  const current = index < 0 ? 0 : Math.min(items[index].quantity, 5, Math.max(0, Math.floor(stock)));
  const quantity = Math.min(5, Math.max(0, Math.floor(stock)), current + Math.max(0, Math.floor(addition.quantity)));
  const added = Math.max(0, quantity - current);
  if (added <= 0) return { items, added: 0, reason: "quantity-limit" };
  if (index < 0) return { items: [...items, { ...addition, quantity }], added };
  return { items: items.map((item, itemIndex) => itemIndex === index ? { ...item, quantity } : item), added, ...(added < addition.quantity ? { reason: "quantity-limit" as const } : {}) };
}

export function removePurchasedBagItems(bag: BagItem[], purchased: BagItem[]): BagItem[] {
  const remaining = new Map<string, number>();
  for (const item of purchased) {
    const key = `${item.productId}\u0000${item.size}`;
    remaining.set(key, (remaining.get(key) ?? 0) + item.quantity);
  }
  return bag.flatMap((item) => {
    const key = `${item.productId}\u0000${item.size}`;
    const remove = Math.min(item.quantity, remaining.get(key) ?? 0);
    remaining.set(key, (remaining.get(key) ?? 0) - remove);
    return item.quantity > remove ? [{ ...item, quantity: item.quantity - remove }] : [];
  });
}
