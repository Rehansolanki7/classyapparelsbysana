import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { addBagQuantity, bagForCatalog, changeBagLine, BAG_LIMIT, readStoredBag, removePurchasedBagItems, writeStoredBag, type BagItem } from "../lib/bag-storage";
import { formatPaise, formatRupees } from "../lib/money";
import { validateAddress } from "../lib/customer";

const item = (productId: string, size = "M", quantity = 1): BagItem => ({ productId, size, quantity });

test("bag additions enforce one ten-line cap and report the actual quantity", () => {
  const full = Array.from({ length: BAG_LIMIT }, (_, index) => item(`p${index}`));
  assert.deepEqual(addBagQuantity(full, item("p10")).reason, "bag-full");
  assert.equal(addBagQuantity([item("p1", "M", 5)], item("p1", "M")).added, 0);
  assert.equal(addBagQuantity([item("p1", "M", 4)], item("p1", "M", 2)).added, 1);
  assert.equal(addBagQuantity([item("p1", "M", 1)], item("p1", "M"), 1).added, 0);
});

test("direct purchase cleanup removes purchased quantities only", () => {
  assert.deepEqual(
    removePurchasedBagItems([item("a", "S", 2), item("b", "M", 3)], [item("b", "M", 1)]),
    [item("a", "S", 2), item("b", "M", 2)],
  );
});

test("cookie bag remains readable and writable when local storage throws", () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  let cookie = `classy_apparels_bag=${encodeURIComponent(JSON.stringify([item("cookie-item")]))}`;
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("quota"); } } } });
  Object.defineProperty(globalThis, "document", { configurable: true, value: { get cookie() { return cookie; }, set cookie(value: string) { cookie = value; } } });
  try {
    assert.deepEqual(readStoredBag(), [item("cookie-item")]);
    assert.equal(writeStoredBag([item("written")]), true);
    assert.match(cookie, /written/);
  } finally {
    Object.defineProperty(globalThis, "window", { configurable: true, value: originalWindow });
    Object.defineProperty(globalThis, "document", { configurable: true, value: originalDocument });
  }
});

test("currency formatting retains paise and international address rules match checkout", () => {
  assert.match(formatPaise(449_910), /4,499\.10/);
  assert.match(formatRupees(4499.1), /4,499\.10/);
  const input = { recipientName: "A Customer", phone: "1234567890", addressLine1: "1 Market Street", city: "Toronto", state: "Ontario", countryCode: "CA", postalCode: "M5V 2T6" };
  assert.ok("error" in validateAddress(input));
  assert.ok(!("error" in validateAddress({ ...input, phone: "+1 234 567 890" })));
});

test("adding a new piece reports the available quantity when stock is low", () => {
  assert.deepEqual(addBagQuantity([], item("new", "M", 4), 2), {
    items: [item("new", "M", 2)], added: 2, reason: "quantity-limit",
  });
});

test("saved quantities survive stock holds, removed products and inactive sizes without entering checkout", () => {
  const saved = [item("held"), item("missing"), item("inactive"), item("limited", "M", 3)];
  const product = (id: string, stock: number, active = true) => ({ id, price: 100, variants: [{ size: "M", stock, active }] });
  const current = bagForCatalog(saved, [product("held", 0), product("inactive", 3, false), product("limited", 1)]);
  assert.equal(current.lines.length, 4);
  assert.deepEqual(current.checkoutItems, [item("limited")]);
  assert.equal(current.bagSubtotal, 100);
  assert.deepEqual(bagForCatalog(saved, []).checkoutItems, []);
  const restored = bagForCatalog(saved, saved.map(({ productId }) => product(productId, 5)));
  assert.deepEqual(restored.checkoutItems, [item("held"), item("missing"), item("inactive"), item("limited", "M", 3)]);
});

test("silent rejection by a browser does not report the bag as saved", () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: { getItem: () => null, setItem: () => {} } } });
  Object.defineProperty(globalThis, "document", { configurable: true, value: { get cookie() { return "unrelated=value"; }, set cookie(_value: string) {} } });
  try {
    assert.equal(writeStoredBag([item("not-stored")]), false);
  } finally {
    Object.defineProperty(globalThis, "window", { configurable: true, value: originalWindow });
    Object.defineProperty(globalThis, "document", { configurable: true, value: originalDocument });
  }
});

test("decrement edits one saved unit even when only one unit can check out", () => {
  const saved = [item("other"), item("limited", "M", 3)];
  const products = [{ id: "limited", price: 100, variants: [{ size: "M", active: true, stock: 1 }] }];
  const drawer = (items: BagItem[]) => bagForCatalog(items, products);
  const { lines } = drawer(saved);
  const reduced = changeBagLine(lines, 1, "decrease");
  assert.deepEqual(reduced, [item("other"), item("limited", "M", 2)]);
  assert.deepEqual(drawer(reduced).checkoutItems, [item("limited")]);
  assert.equal(drawer(reduced).bagSubtotal, 100);
  assert.deepEqual(changeBagLine(lines, 1, "increase"), saved);
  assert.deepEqual(changeBagLine(lines, 1, "remove"), [item("other")]);
  const last = changeBagLine(drawer(reduced).lines, 1, "decrease");
  assert.deepEqual(last, [item("other"), item("limited")]);
  assert.deepEqual(changeBagLine(drawer(last).lines, 1, "decrease"), [item("other")]);
});

test("increasing a saved line respects stock and the five-unit limit", () => {
  const increase = (quantity: number, stock: number) =>
    changeBagLine([{ item: item("suit", "M", quantity), stock }], 0, "increase")[0].quantity;
  assert.equal(increase(1, 2), 2);
  assert.equal(increase(2, 2), 2);
  assert.equal(increase(5, 8), 5);
});

test("a readable stale local bag cannot be reported as a successful cookie save", () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const previous = [item("previous")];
  let cookie = "";
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: { getItem: () => JSON.stringify(previous), setItem() { throw new Error("quota"); } } } });
  Object.defineProperty(globalThis, "document", { configurable: true, value: { get cookie() { return cookie; }, set cookie(value: string) { cookie = value; } } });
  try {
    assert.equal(writeStoredBag([item("new")]), false);
    assert.deepEqual(readStoredBag(), previous);
  } finally {
    Object.defineProperty(globalThis, "window", { configurable: true, value: originalWindow });
    Object.defineProperty(globalThis, "document", { configurable: true, value: originalDocument });
  }
});

test("both bag entry points reject failed saves before updating the drawer or opening it", async () => {
  for (const [path, openDrawer] of [["../app/storefront.tsx", "setCartOpen"], ["../app/shop/shop-client.tsx", "setBagOpen"]]) {
    const source = await readFile(new URL(path, import.meta.url), "utf8");
    const save = source.slice(source.indexOf("function saveBag("), source.indexOf("function addToBag("));
    assert.match(save, /if \(!writeStoredBag\(next\)\) return false;\s*setBag\(next\)/);
    assert.match(save, /if \(!saveBag\(next\)\) setBagSaveError\(BAG_SAVE_ERROR\)/);
    const add = source.slice(source.indexOf("function addToBag("), source.indexOf("\n  return (", source.indexOf("function addToBag(")));
    assert.match(add, new RegExp("if \\(!saveBag\\(result\\.items\\)\\) \\{[\\s\\S]*?return;\\s*\\}[\\s\\S]*?" + openDrawer + "\\(true\\)"));
    assert.match(source, /<BagLines lines=\{lines\} onChange=\{changeBag\}/);
    assert.match(source, /role="alert"\>\{bagSaveError\}/);
  }
});
