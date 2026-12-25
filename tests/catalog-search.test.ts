import assert from "node:assert/strict";
import test from "node:test";
import { matchesCatalogQuery, normalizeCatalogText } from "../lib/catalog-search";

test("plain and styled catalogue text share the same search and colour key", () => {
  const styled = "𝑩𝒐𝒕𝒕𝒍𝒆 𝑮𝒓𝒆𝒆𝒏 𝑺𝒐𝒍𝒊𝒅 𝑺𝒆𝒕";
  assert.equal(normalizeCatalogText(styled), normalizeCatalogText("  Bottle Green Solid Set  "));
  assert.equal(normalizeCatalogText("𝑩𝒖𝒓𝒈𝒖𝒏𝒅𝒚"), normalizeCatalogText("BURGUNDY"));
  const description = "Elegant solid bottle green set featuring side loops.";
  assert.equal(normalizeCatalogText(`${styled} ${description}`).includes(normalizeCatalogText("Bottle Green Solid Set")), true);
  assert.equal(normalizeCatalogText(`${styled} ${description}`).includes(normalizeCatalogText("Black Silk")), false);
});

test("catalogue search includes a product's category without sacrificing existing matches", () => {
  const product = { name: "LAYLA SET", color: "ROYAL BLUE", description: "Embroidered suit", category: "3-piece sets" };
  assert.equal(matchesCatalogQuery(product, "3-piece"), true);
  assert.equal(matchesCatalogQuery(product, "LAYLA"), true);
  assert.equal(matchesCatalogQuery(product, "royal blue"), true);
  assert.equal(matchesCatalogQuery(product, "embroidered suit"), true);
  assert.equal(matchesCatalogQuery(product, "  "), true);
  assert.equal(matchesCatalogQuery(product, "2-piece"), false);
  assert.equal(matchesCatalogQuery(product, "ZORRO-NONMATCH-671"), false);
  assert.equal(matchesCatalogQuery({ ...product, name: "𝑩𝒐𝒕𝒕𝒍𝒆 𝑮𝒓𝒆𝒆𝒏 𝑺𝒐𝒍𝒊𝒅 𝑺𝒆𝒕" }, "Bottle Green Solid Set"), true);
});
