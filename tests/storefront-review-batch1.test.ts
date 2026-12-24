import assert from "node:assert/strict";
import test from "node:test";
import { productSlug } from "../lib/product-slug";
import { inPriceBand, priceBands } from "../lib/price-bands";
import { cleanOrderNumber, orderNumberProblem } from "../lib/order-number";
import { codeProblem, emailProblem, passwordProblem } from "../lib/form-rules";
import { describeSections } from "../lib/product-description";

test("product slugs turn styled Unicode letters into readable links", () => {
  assert.equal(productSlug("𝓔𝓽 Sea Mist"), "et-sea-mist");
  assert.equal(productSlug("Sea Mist 3-Piece Suit Set"), "sea-mist-3-piece-suit-set");
});

test("price bands come from the real catalogue range and cover every price exactly once", () => {
  const prices = [2399, 2499, 2899, 3199, 3499, 3999, 4500, 4999, 5500, 6999, 8500, 15000];
  const bands = priceBands(prices);
  assert.ok(bands.length >= 2);
  assert.match(bands[0].label, /^Up to /);
  assert.match(bands[bands.length - 1].label, /^Above /);
  for (const price of prices) {
    assert.equal(bands.filter((band) => inPriceBand(price, band)).length, 1, `price ${price}`);
  }
});

test("price bands are empty when there is no real range to split", () => {
  assert.deepEqual(priceBands([]), []);
  assert.deepEqual(priceBands([2499]), []);
  assert.deepEqual(priceBands([2499, 2499]), []);
});

test("order numbers accept spaces, hyphens and lower case", () => {
  assert.equal(cleanOrderNumber(" cas 1234-5678 9012 34 "), "CAS12345678901234");
  assert.equal(orderNumberProblem("cas 1234-5678-9012-34"), "");
});

test("order number problems are specific", () => {
  assert.match(orderNumberProblem(""), /Enter your order number/);
  assert.match(orderNumberProblem("12345678901234"), /start with CAS/);
  assert.match(orderNumberProblem("CAS123"), /start with CAS/);
});

test("email, password and code checks give plain messages", () => {
  assert.equal(emailProblem(" name@example.com "), "");
  assert.match(emailProblem("name@"), /like name@example.com/);
  assert.match(emailProblem(" "), /Enter your email/);
  assert.equal(passwordProblem("abcdefghi1"), "");
  assert.match(passwordProblem("short1"), /at least 10 characters/);
  assert.equal(codeProblem("123456"), "");
  assert.match(codeProblem("12345"), /6-digit code/);
});

test("product descriptions split labelled sections and keep plain text whole", () => {
  assert.deepEqual(describeSections("Fabric: Velvet. Work: Embroidered 🌸 Style: Fitted Perfect for: Weddings"), [
    { label: "Fabric", text: "Velvet." },
    { label: "Work", text: "Embroidered 🌸" },
    { label: "Style", text: "Fitted" },
    { label: "Perfect for", text: "Weddings" },
  ]);
  assert.deepEqual(describeSections("A soft aqua set with florals."), [{ label: "", text: "A soft aqua set with florals." }]);
  assert.deepEqual(describeSections("Fabric: Cotton\nWork: Thread"), [
    { label: "Fabric", text: "Cotton" },
    { label: "Work", text: "Thread" },
  ]);
});
