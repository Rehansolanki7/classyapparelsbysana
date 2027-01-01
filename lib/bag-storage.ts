// Shared browser storage for the shopping bag. The shop drawer and product pages both read and write here,
// so a piece added on a product page appears in the same bag.
export type BagItem = { productId: string; size: string; quantity: number };

export const BAG_KEY = "classy-apparels-bag-v1";
export const BAG_COOKIE = "classy_apparels_bag";
export const BAG_LIMIT = 10;
export const BAG_SAVE_ERROR = "Your browser could not save this bag change. Allow site storage and try again.";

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
  try { window.localStorage.setItem(BAG_KEY, serialized); wrote = window.localStorage.getItem(BAG_KEY) === serialized; } catch { /* Cookie backup remains available. */ }
  try {
    const pair = `${BAG_COOKIE}=${encodeURIComponent(serialized)}`;
    document.cookie = `${pair}; path=/; max-age=2592000; samesite=lax`;
    wrote ||= document.cookie.split("; ").includes(pair);
  } catch { /* Payment confirmation must not depend on optional browser storage. */ }
  // A rejected local write can leave an older readable bag that shadows a newer cookie.
  return wrote && JSON.stringify(readStoredBag()) === serialized;
}

export function addBagQuantity(items: BagItem[], addition: BagItem, stock = 5): { items: BagItem[]; added: number; reason?: "bag-full" | "quantity-limit" } {
  const index = items.findIndex((item) => item.productId === addition.productId && item.size === addition.size);
  if (index < 0 && items.length >= BAG_LIMIT) return { items, added: 0, reason: "bag-full" };
  const current = index < 0 ? 0 : Math.min(items[index].quantity, 5, Math.max(0, Math.floor(stock)));
  const quantity = Math.min(5, Math.max(0, Math.floor(stock)), current + Math.max(0, Math.floor(addition.quantity)));
  const added = Math.max(0, quantity - current);
  if (added <= 0) return { items, added: 0, reason: "quantity-limit" };
  const next = index < 0
    ? [...items, { ...addition, quantity }]
    : items.map((item, itemIndex) => itemIndex === index ? { ...item, quantity } : item);
  return { items: next, added, ...(added < addition.quantity ? { reason: "quantity-limit" as const } : {}) };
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

// Stock can change temporarily while another checkout holds a piece.
// Never overwrite the saved bag with this snapshot of what can be purchased.
export function bagForCatalog<T extends { id: string; price: number; variants: { size: string; active: boolean; stock: number }[] }>(bag: BagItem[], products: T[]) {
  const lines = bag.map((item) => {
    const product = products.find((candidate) => candidate.id === item.productId);
    const variant = product?.variants.find((candidate) => candidate.active && candidate.size === item.size);
    const stock = Math.max(0, variant?.stock ?? 0);
    return { item, product, stock, quantity: Math.min(item.quantity, stock) };
  });
  const checkoutItems = lines.flatMap(({ item, quantity }) => quantity > 0 ? [{ ...item, quantity }] : []);
  const bagSubtotal = lines.reduce((sum, line) => sum + (line.product?.price ?? 0) * line.quantity, 0);
  return { lines, checkoutItems, bagSubtotal };
}

// The stepper edits saved quantities. Temporary stock limits constrain increases and checkout only.
export function changeBagLine(
  lines: { item: BagItem; stock: number }[],
  index: number,
  action: "decrease" | "increase" | "remove",
): BagItem[] {
  return lines.flatMap(({ item, stock }, lineIndex) => {
    if (lineIndex !== index) return [item];
    if (action === "remove" || (action === "decrease" && item.quantity === 1)) return [];
    if (action === "increase" && item.quantity >= Math.min(stock, 5)) return [item];
    return [{ ...item, quantity: item.quantity + (action === "increase" ? 1 : -1) }];
  });
}
