import { test } from "node:test";
import assert from "node:assert/strict";
import { photo } from "../lib/photo";

test("Hostinger media and static thumbnails use small responsive candidates", () => {
  for (const path of ["/media/products/item.webp", "/products/photo.webp"]) {
    const thumbnail = photo(path, "thumb");
    assert.equal(thumbnail.sizes, "96px");
    assert.match(thumbnail.srcSet ?? "", /w=96&/);
    assert.match(thumbnail.srcSet ?? "", /w=256&/);
    assert.match(photo(path, "card").sizes ?? "", /vw/);
  }
  assert.deepEqual(photo("https://example.test/external.jpg", "card"), { src: "https://example.test/external.jpg" });
});

test("the image optimizer leaves the gallery description or decorative thumbnail label intact", () => {
  for (const src of ["/media/products/item.webp", "https://example.test/external.jpg"]) {
    const gallery = { alt: "Sea Mist, view 2", ...photo(src, "detail") };
    const thumbnail = { alt: "", ...photo(src, "thumb") };
    assert.equal(gallery.alt, "Sea Mist, view 2");
    assert.equal(thumbnail.alt, "");
  }
});
