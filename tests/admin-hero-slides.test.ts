import assert from "node:assert/strict";
import test from "node:test";
import { liveHeroProductIds, MAX_HERO_SLIDES } from "../lib/storefront-settings";

test("hero slides keep the admin's order and drop unknown, inactive and repeated products", () => {
  assert.deepEqual(liveHeroProductIds(["b", "x", "a", "b"], new Set(["a", "b"])), ["b", "a"]);
  assert.deepEqual(liveHeroProductIds([], new Set(["a"])), []);
});

test("hero slides never exceed the slideshow limit", () => {
  const ids = Array.from({ length: MAX_HERO_SLIDES + 5 }, (_, index) => `p${index}`);
  assert.equal(liveHeroProductIds(ids, new Set(ids)).length, MAX_HERO_SLIDES);
});
