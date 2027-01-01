import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PathnameContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { createRequire } from "node:module";
import { FALLBACK_PRODUCT } from "../lib/catalog";
import { FALLBACK_CATEGORY } from "../lib/categories";
import { galleryImageIndex, gallerySwipeStep } from "../lib/mobile-shop";
import { defaultStorefrontSettings } from "../lib/storefront-settings";

// Load Next's CommonJS image entrypoint with the same default interop as the app build.
const load = createRequire(import.meta.url);
const CheckoutClient = (load("../app/checkout/checkout-client") as typeof import("../app/checkout/checkout-client")).default;
const ShopClient = (load("../app/shop/shop-client") as typeof import("../app/shop/shop-client")).default;

test("a size unavailable in the selected category reports a filter mismatch", () => {
  const params = new URLSearchParams({ category: FALLBACK_CATEGORY.slug, size: "M" });
  const html = renderToStaticMarkup(createElement(PathnameContext.Provider, { value: "/shop" },
    createElement(SearchParamsContext.Provider, { value: params },
    createElement(ShopClient, {
      products: [{ ...FALLBACK_PRODUCT, variants: FALLBACK_PRODUCT.variants.slice(0, 1) }],
      categories: [FALLBACK_CATEGORY],
      settings: defaultStorefrontSettings,
    }))));
  assert.ok(html.includes("No pieces match those filters."));
});

test("gallery only advances on deliberate horizontal swipes", () => {
  assert.equal(gallerySwipeStep(-75, 12), 1);
  assert.equal(gallerySwipeStep(75, -12), -1);
  assert.equal(gallerySwipeStep(45, 140), 0);
  assert.equal(gallerySwipeStep(-48, -48), 0);
  assert.equal(gallerySwipeStep(-40, 2), 0);
});

test("one missing packed weight blocks a misleading shipping total even in a mixed bag", () => {
  const missing = { ...FALLBACK_PRODUCT, id: "missing-weight", packedWeightGrams: 0 };
  for (const products of [[missing], [missing, FALLBACK_PRODUCT]]) {
    const html = renderToStaticMarkup(createElement(CheckoutClient, {
      products,
      initialItems: products.map(product => ({ productId: product.id, size: "M", quantity: 1 })),
    }));
    assert.ok(html.includes("Before shipping"));
    assert.ok(html.includes("Manual quote"));
    assert.ok(html.includes("Product total"));
    assert.ok(html.includes("Product shipping setup is pending"));
    assert.ok(!html.includes("pay-button"));
    assert.ok(!decodeURIComponent(html).includes("Order total:"));
  }
});

test("the sticky purchase bar and its safe-area clearance share a breakpoint", async () => {
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const mobile = css.split("@media (max-width: 700px) {").slice(1).map(block => block.split("\n}")[0]);
  const sticky = mobile.find(block => block.includes(".product-sticky-action { display: flex; }"));
  assert.match(sticky ?? "", /\.product-page \{ padding-bottom: calc\(78px \+ env\(safe-area-inset-bottom\)\)/);
});

test("only one bag notice announces updates when both actions are rendered", async () => {
  const product = await readFile(new URL("../app/products/[slug]/product-detail.tsx", import.meta.url), "utf8");
  assert.equal(product.match(/role="status">\{bagNotice\}/g)?.length, 1);
});

test("gallery and zoom retain the selected photo or start at the first available one", () => {
  const photos = ["front.webp", "detail.webp", "back.webp"];
  assert.equal(galleryImageIndex(photos, null), 0);
  assert.equal(galleryImageIndex(photos, "back.webp"), 2);
  assert.equal(galleryImageIndex(["front.webp", "back.webp"], "back.webp"), 1);
  assert.equal(galleryImageIndex(["new.webp"], "back.webp"), 0);
});
