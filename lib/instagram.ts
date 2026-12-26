import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "../db";
import { instagramConnection, instagramImports, productImages, products, productVariants } from "../db/schema";
import { recordEvent } from "./logging";
import { saveUpload, uploadUrl } from "./uploads";

export type InstagramMedia = {
  id: string;
  caption?: string;
  media_type?: string;
  media_url?: string;
  permalink?: string;
  timestamp?: string;
  children?: { data?: Array<{ media_type?: string; media_url?: string }> };
};
type ImportRow = typeof instagramImports.$inferSelect;
export type SyncResult = { status: "not_configured" } | { status: "failed" } | { status: "ok"; imported: number; checked: number };

const DAY = 24 * 60 * 60 * 1000;
const MAX_PHOTOS = 10;
const SIZES = ["S", "M", "L", "XL", "XXL", "XXXL", "4XL"];
const dbTime = (date: Date) => date.toISOString().slice(0, 19).replace("T", " ");
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export function instagramConfigured() {
  return Boolean(process.env.INSTAGRAM_ACCESS_TOKEN?.trim());
}

/** Every photo of a carousel, the single photo of an image post, nothing for reels/videos. */
export function postPhotoUrls(media: InstagramMedia) {
  const parts = media.media_type === "CAROUSEL_ALBUM" ? media.children?.data ?? [] : [media];
  return parts.filter((part) => part.media_type === "IMAGE" && part.media_url).map((part) => part.media_url as string).slice(0, MAX_PHOTOS);
}

export function draftName(caption: string) {
  return caption.split("\n").find((line) => line.trim())?.trim().slice(0, 100) || "Instagram product";
}

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

function imageExtension(contentType: string) {
  if (contentType.includes("png")) return "png";
  if (contentType.includes("webp")) return "webp";
  return "jpg";
}

/** Turns one imported post into a private draft product with all its photos. Used by the sync and the manual queue. */
export async function createDraftFromImport(item: ImportRow) {
  const name = draftName(item.caption);
  const productId = crypto.randomUUID();
  const slug = `${slugify(name) || "instagram-product"}-${item.instagramMediaId.slice(-6).toLowerCase()}`;
  const keys = item.imageKeys ? item.imageKeys.split(",") : item.imageKey ? [item.imageKey] : [];
  const urls = keys.length ? keys.map(uploadUrl) : [item.sourceUrl];
  await getDb().transaction(async (tx) => {
    await tx.insert(products).values({ id: productId, slug, name, subtitle: "Imported from Instagram", description: item.caption, pricePaise: 0, status: "draft", primaryImage: urls[0], source: "instagram", instagramMediaId: item.instagramMediaId, instagramPermalink: item.permalink });
    await tx.insert(productImages).values(urls.map((url, position) => ({ productId, url, alt: `${name}, view ${position + 1}`, position })));
    await tx.insert(productVariants).values(SIZES.map((size) => ({ productId, size, sku: `CAS-${productId.slice(0, 6).toUpperCase()}-${size}`, stock: 0 })));
    await tx.update(instagramImports).set({ status: "imported", importedProductId: productId }).where(eq(instagramImports.id, item.id));
  });
  return productId;
}

// Instagram tokens last 60 days and can be renewed with themselves. The renewed
// copy is kept in the database; a token newly pasted into the environment wins.
async function currentToken() {
  const seed = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
  if (!seed) return null;
  const [row] = await getDb().select().from(instagramConnection).where(eq(instagramConnection.id, 1)).limit(1);
  if (row && row.seedHash === hash(seed)) return { seed, token: row.accessToken, expiresAt: new Date(`${row.expiresAt.replace(" ", "T")}Z`) };
  return { seed, token: seed, expiresAt: null };
}

async function renewIfDue(current: NonNullable<Awaited<ReturnType<typeof currentToken>>>) {
  if (current.expiresAt && current.expiresAt.getTime() - Date.now() > 30 * DAY) return current.token;
  try {
    const endpoint = new URL("https://graph.instagram.com/refresh_access_token");
    endpoint.searchParams.set("grant_type", "ig_refresh_token");
    endpoint.searchParams.set("access_token", current.token);
    const response = await fetch(endpoint, { headers: { accept: "application/json" } });
    const body = (await response.json()) as { access_token?: string; expires_in?: number };
    if (!response.ok || !body.access_token || !body.expires_in) throw new Error(`renewal status ${response.status}`);
    const values = { accessToken: body.access_token, seedHash: hash(current.seed), expiresAt: dbTime(new Date(Date.now() + body.expires_in * 1000)) };
    await getDb().insert(instagramConnection).values({ id: 1, ...values }).onDuplicateKeyUpdate({ set: { ...values, updatedAt: dbTime(new Date()) } });
    return body.access_token;
  } catch (error) {
    // A token under 24 hours old cannot be renewed yet, so stay quiet until expiry is near.
    if (current.expiresAt && current.expiresAt.getTime() - Date.now() < 7 * DAY) await recordEvent({ severity: "warning", eventType: "instagram.token_renewal_failed", detail: error instanceof Error ? error.message : "unknown" });
    return current.token;
  }
}

async function importPost(media: InstagramMedia) {
  const urls = postPhotoUrls(media);
  if (!media.id || !urls.length) return false;
  const db = getDb();
  const [seen] = await db.select({ id: instagramImports.id }).from(instagramImports).where(eq(instagramImports.instagramMediaId, media.id)).limit(1);
  if (seen) return false;
  const keys: string[] = [];
  for (const [index, url] of urls.entries()) {
    try {
      const image = await fetch(url);
      const contentType = image.headers.get("content-type") ?? "";
      if (!image.ok || !contentType.startsWith("image/")) continue;
      const key = `instagram/${media.id}-${index + 1}.${imageExtension(contentType)}`;
      await saveUpload(key, await image.arrayBuffer());
      keys.push(key);
    } catch { /* counted below */ }
  }
  // A post missing photos is retried on the next run instead of becoming a half-empty draft.
  if (keys.length < urls.length) return false;
  try {
    await db.insert(instagramImports).values({ instagramMediaId: media.id, caption: media.caption?.slice(0, 5000) ?? "", mediaType: media.media_type ?? "IMAGE", imageKey: keys[0], imageKeys: keys.join(","), sourceUrl: urls[0].slice(0, 500), permalink: media.permalink ?? "", publishedAt: media.timestamp ? media.timestamp.slice(0, 19).replace("T", " ") : null });
  } catch { return false; } // a parallel sync already saved this post
  const [item] = await db.select().from(instagramImports).where(eq(instagramImports.instagramMediaId, media.id)).limit(1);
  await createDraftFromImport(item);
  return true;
}

/** Checks the latest 25 posts and makes a private draft product for each new photo post. */
export async function syncInstagramPosts(): Promise<SyncResult> {
  const current = await currentToken();
  if (!current) return { status: "not_configured" };
  const token = await renewIfDue(current);
  const endpoint = new URL(`https://graph.instagram.com/${encodeURIComponent(process.env.INSTAGRAM_USER_ID?.trim() || "me")}/media`);
  endpoint.searchParams.set("fields", "id,caption,media_type,media_url,permalink,timestamp,children{media_type,media_url}");
  endpoint.searchParams.set("limit", "25");
  endpoint.searchParams.set("access_token", token);
  try {
    const response = await fetch(endpoint, { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error(`Instagram answered ${response.status}`);
    const posts = ((await response.json()) as { data?: InstagramMedia[] }).data ?? [];
    let imported = 0;
    for (const media of posts) if (await importPost(media)) imported += 1;
    return { status: "ok", imported, checked: posts.length };
  } catch (error) {
    await recordEvent({ severity: "warning", eventType: "instagram.sync_failed", detail: error instanceof Error ? error.message : "unknown" });
    return { status: "failed" };
  }
}
