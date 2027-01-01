import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import CheckoutPage from "../app/checkout/page";
import { checkoutWeightGrams, loadRazorpay, shippingRupees } from "../app/checkout/payment";

test("a missing or malformed shipping amount is different from an explicit free quote", () => {
  for (const value of [undefined, null, "", "0", NaN, Infinity, -1, 0.5]) assert.equal(shippingRupees(value), null);
  assert.equal(shippingRupees(0), 0);
  assert.equal(shippingRupees(12345), 123.45);
});

test("concurrent Razorpay loads share the result and a failed load can be retried", async (t) => {
  const scripts: EventTarget[] = [];
  const browser = { setTimeout, clearTimeout, Razorpay: undefined as unknown };
  const dom = {
    querySelector: () => null,
    createElement: () => Object.assign(new EventTarget(), { remove() { scripts.pop(); } }),
    head: { appendChild(script: EventTarget) { scripts.push(script); } },
  };
  Object.assign(globalThis, { window: browser, document: dom });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "window");
    Reflect.deleteProperty(globalThis, "document");
  });
  const first = loadRazorpay();
  const second = loadRazorpay();
  assert.equal(first, second);
  assert.equal(scripts.length, 1);
  scripts[0].dispatchEvent(new Event("error"));
  assert.deepEqual(await Promise.all([first, second]), [false, false]);
  assert.equal(scripts.length, 0);
  const retry = loadRazorpay();
  const concurrent = loadRazorpay();
  browser.Razorpay = class {};
  scripts[0].dispatchEvent(new Event("load"));
  assert.deepEqual(await Promise.all([retry, concurrent]), [true, true]);
});

test("a pending order without a bag survives sign-in and registration redirects", async () => {
  const host = process.env.DB_HOST;
  const fallback = process.env.ALLOW_CATALOG_FALLBACK;
  delete process.env.DB_HOST;
  process.env.ALLOW_CATALOG_FALLBACK = "true";
  try {
    const page = await CheckoutPage({ searchParams: Promise.resolve({ pending: "cas12345678901234" }) });
    const links = JSON.stringify(page, ["props", "children", "href"]);
    assert.equal(links.match(/return_to=%2Fcheckout%3Fpending%3DCAS12345678901234/g)?.length, 2);
  } finally {
    if (host === undefined) delete process.env.DB_HOST; else process.env.DB_HOST = host;
    if (fallback === undefined) delete process.env.ALLOW_CATALOG_FALLBACK; else process.env.ALLOW_CATALOG_FALLBACK = fallback;
  }
});

test("pending lookup errors offer tracking instead of falling through to payment", async () => {
  const page = await readFile(new URL("../app/checkout/page.tsx", import.meta.url), "utf8");
  assert.match(page, /try \{\s*\[order\] = await getDb\(\)[\s\S]*?eq\(orders.email, initialCustomer.email\)[\s\S]*?catch \{\s*return <main[\s\S]*?\/track-order\?order=\$\{pending\}/);
});

test("a single rejected product can be rechecked without another payment attempt", () => {
  const items = [{ productId: "a", quantity: 2 }];
  const rejected = [{ id: "a", packedWeightGrams: 400 }];
  assert.equal(checkoutWeightGrams(items, rejected, rejected), null);
  assert.equal(checkoutWeightGrams(items, [{ id: "a", packedWeightGrams: 0 }], rejected), null);
  assert.equal(checkoutWeightGrams(items, [{ id: "a", packedWeightGrams: 350 }], rejected), 700);
});

test("removing another item cannot clear a server weight rejection", () => {
  const items = [{ productId: "a", quantity: 1 }, { productId: "b", quantity: 1 }];
  const rejected = [{ id: "a", packedWeightGrams: 400 }, { id: "b", packedWeightGrams: 200 }];
  const fresh = [{ id: "a", packedWeightGrams: 0 }, { id: "b", packedWeightGrams: 200 }];
  assert.equal(checkoutWeightGrams(items, rejected, rejected), null);
  assert.equal(checkoutWeightGrams([items[0]], rejected, rejected), null);
  assert.equal(checkoutWeightGrams([items[0]], fresh, rejected), null);
  assert.equal(checkoutWeightGrams([items[1]], fresh, rejected), 200);
  assert.equal(checkoutWeightGrams(items, [fresh[1]], rejected), null);
});

test("an empty cart has a zero weight, while unknown and invalid weights are distinct", () => {
  const valid = [{ id: "a", packedWeightGrams: 400 }];
  const items = [{ productId: "a", quantity: 2 }];
  assert.equal(checkoutWeightGrams([], valid, null), 0);
  assert.equal(checkoutWeightGrams([], valid, valid), 0);
  assert.equal(checkoutWeightGrams(items, [], null), null);
  for (const weight of [0, -50, NaN, Infinity]) {
    assert.equal(checkoutWeightGrams(items, [{ id: "a", packedWeightGrams: weight }], null), null);
  }
  assert.equal(checkoutWeightGrams(items, valid, null), 800);
});
