import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { draftName, postPhotoUrls } from "../lib/instagram";

test("a carousel yields every photo and skips video slides", () => {
  const urls = postPhotoUrls({ id: "1", media_type: "CAROUSEL_ALBUM", children: { data: [{ media_type: "IMAGE", media_url: "a" }, { media_type: "VIDEO", media_url: "v" }, { media_type: "IMAGE", media_url: "b" }] } });
  assert.deepEqual(urls, ["a", "b"]);
});

test("a single photo post yields its photo, a reel yields none", () => {
  assert.deepEqual(postPhotoUrls({ id: "2", media_type: "IMAGE", media_url: "p" }), ["p"]);
  assert.deepEqual(postPhotoUrls({ id: "3", media_type: "VIDEO", media_url: "v" }), []);
});

test("a carousel is capped at ten photos", () => {
  const children = { data: Array.from({ length: 14 }, (_, index) => ({ media_type: "IMAGE", media_url: `u${index}` })) };
  assert.equal(postPhotoUrls({ id: "4", media_type: "CAROUSEL_ALBUM", children }).length, 10);
});

test("the draft name is the first caption line, or a fallback", () => {
  assert.equal(draftName("\n  Sea Mist set  \nsizes S-XL"), "Sea Mist set");
  assert.equal(draftName(""), "Instagram product");
});

test("the Instagram migration is registered", async () => {
  assert.match(await readFile(new URL("../scripts/migrate-hostinger.ts", import.meta.url), "utf8"), /0015_instagram_auto_drafts/);
});
