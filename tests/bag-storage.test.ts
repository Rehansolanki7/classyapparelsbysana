import test from "node:test";
import assert from "node:assert/strict";
import { addBagQuantity, BAG_LIMIT, readStoredBag, removePurchasedBagItems, writeStoredBag, type BagItem } from "../lib/bag-storage";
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
