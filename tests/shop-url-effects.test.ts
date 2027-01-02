import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PathnameContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { FALLBACK_PRODUCT } from "../lib/catalog";
import { defaultStorefrontSettings } from "../lib/storefront-settings";

const load = createRequire(import.meta.url);
const ShopClient = (load("../app/shop/shop-client") as typeof import("../app/shop/shop-client")).default;
const WhatsAppFloat = (load("../app/components/whatsapp-float") as typeof import("../app/components/whatsapp-float")).default;

test("an unrecognized availability value behaves like an unfiltered shop", () => {
  const render = (query: string) => renderToStaticMarkup(createElement(PathnameContext.Provider, { value: "/shop" },
    createElement(SearchParamsContext.Provider, { value: new URLSearchParams(query) },
      createElement(ShopClient, { products: [FALLBACK_PRODUCT], categories: [], settings: defaultStorefrontSettings }))));
  assert.ok(render("availability=in_stock").includes('class="shop-card"'));
  assert.ok(!render("availability=sold_out").includes('class="shop-card"'));
  assert.ok(render("availability=typo") === render(""));
});

test("hidden WhatsApp bubbles register no effects, including overlap observers", (t) => {
  const effect = t.mock.method(React, "useEffect", () => {});
  const render = (pathname: string, message?: string) => renderToStaticMarkup(createElement(PathnameContext.Provider, { value: pathname },
    createElement<{ message?: string }>(WhatsAppFloat, { message })));
  for (const path of ["/", "/shop", "/products/sea-mist", "/admin", "/admin/orders", "/checkout", "/checkout/return"]) {
    assert.equal(render(path), "");
  }
  assert.equal(render("/checkout", "Help"), "");
  assert.equal(effect.mock.callCount(), 0);
  assert.match(render("/shop", "Product help"), /whatsapp-float/);
  assert.ok(effect.mock.callCount() > 0);
});
