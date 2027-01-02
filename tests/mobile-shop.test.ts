import test from "node:test";
import assert from "node:assert/strict";
import { hasAvailableSize, normalizeBaseColour, safeShopReturnTo, shopColourFilter, shopProductHref } from "../lib/mobile-shop";

test("normalizes a clear base colour without rewriting its description", () => {
  assert.equal(normalizeBaseColour("BLACK with White Embroidery"), "black");
  assert.equal(normalizeBaseColour("black silhouette with contrast cuffs"), "black");
  assert.equal(normalizeBaseColour("Cotton with a black silhouette and soft finish"), "black");
  assert.equal(normalizeBaseColour("White with black contrast embroidery"), "white");
  assert.equal(normalizeBaseColour("Aqua with lilac detailing"), "aqua");
  assert.equal(normalizeBaseColour("Pure cotton, breathable and soft"), "");
});

test("only restores a local shop URL", () => {
  assert.equal(safeShopReturnTo("/shop?category=kaftans&colour=black"), "/shop?category=kaftans&colour=black");
  assert.equal(safeShopReturnTo("https://evil.example/shop"), "/shop");
  assert.equal(safeShopReturnTo("//evil.example/shop"), "/shop");
  assert.equal(safeShopReturnTo("/products/mahira"), "/shop");
});

test("available size matching excludes inactive and sold-out variants", () => {
  const variants = [
    { size: "S", active: true, stock: 0 },
    { size: "M", active: false, stock: 4 },
    { size: "L", active: true, stock: 2 },
  ];
  assert.equal(hasAvailableSize(variants, "L"), true);
  assert.equal(hasAvailableSize(variants, "S"), false);
  assert.equal(hasAvailableSize(variants, "M"), false);
});

test("shared colour filters match the dropdown and catalogue regardless of casing", () => {
  const colours = ["blue", "black"];
  assert.equal(shopColourFilter("BlAcK", colours), "black");
  assert.equal(shopColourFilter("ＢＬＵＥ", colours), "blue");
  assert.equal(shopColourFilter("red", colours), "all");
  assert.equal(shopColourFilter(null, colours), "all");
});

test("renamed product links carry only the first local shop return URL, with its filters intact", () => {
  const filters = "/shop?size=M&colour=blue&q=light%20blue";
  const back = safeShopReturnTo(["/shop/?size=M&colour=blue&q=light%20blue", "//example.com"]);
  assert.equal(back, filters);
  const redirect = new URL(shopProductHref("new-name", back), "https://example.com");
  assert.equal(redirect.pathname, "/products/new-name");
  assert.deepEqual([...redirect.searchParams], [["returnTo", filters]]);
  assert.equal(safeShopReturnTo(["//example.com", filters]), "/shop");
  assert.equal(safeShopReturnTo("/shop/other?size=M"), "/shop");
  assert.equal(shopProductHref("new-name", "/shop"), "/products/new-name");
});
