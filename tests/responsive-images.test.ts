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

test("a completed optimizer failure before hydration falls back on attachment", () => {
  const src = "/media/products/item.webp";
  const attrs = photo(src, "detail");
  let hasSrcSet = true;
  const image = {
    complete: true,
    naturalWidth: 0,
    currentSrc: "https://example.test" + attrs.src,
    src: attrs.src,
    hasAttribute: (name: string) => name === "srcset" && hasSrcSet,
    removeAttribute: (name: string) => { if (name === "srcset") hasSrcSet = false; },
  };
  attrs.ref?.(image as unknown as HTMLImageElement);
  assert.equal(image.src, src);
  assert.equal(hasSrcSet, false);
  // A repeated error on the original image cannot create a retry loop.
  attrs.onError?.({ currentTarget: image as unknown as HTMLImageElement });
  assert.equal(image.src, src);
});

test("attachment preserves lazy, successful, and previously selected optimizer images", () => {
  const src = "/media/products/item.webp";
  const attrs = photo(src, "card");
  for (const state of [
    { complete: false, naturalWidth: 0, currentSrc: "" },
    { complete: true, naturalWidth: 0, currentSrc: "" },
    { complete: true, naturalWidth: 384, currentSrc: "https://example.test" + attrs.src },
    { complete: true, naturalWidth: 0, currentSrc: "https://example.test/_next/image?url=%2Fmedia%2Fproducts%2Fprevious.webp&w=384&q=75" },
  ]) {
    const image = {
      ...state, src: attrs.src,
      hasAttribute: () => true,
      removeAttribute: () => { assert.fail("Unexpected fallback"); },
    };
    attrs.ref?.(image as unknown as HTMLImageElement);
    assert.equal(image.src, attrs.src);
  }
});
