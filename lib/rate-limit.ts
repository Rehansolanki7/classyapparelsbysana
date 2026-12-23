type Bucket = { attempts: number; resetAt: number; blockedUntil: number };

declare global {
  var classyApparelsRateLimits: Map<string, Bucket> | undefined;
}

function buckets() {
  if (!global.classyApparelsRateLimits) global.classyApparelsRateLimits = new Map();
  return global.classyApparelsRateLimits;
}

const SWEEP_EVERY_MS = 60_000;
const MAX_BUCKETS = 20_000;
let sweptAt = 0;

/**
 * Our own proxy appends the address it saw to the right of X-Forwarded-For; anything
 * further left was typed by the visitor and must not pick the rate-limit bucket.
 * Set TRUSTED_PROXY_HOPS=2 when a CDN sits in front of the proxy.
 */
export function clientAddress(request: Request) {
  const hops = Math.max(1, Math.floor(Number(process.env.TRUSTED_PROXY_HOPS)) || 1);
  const forwarded = (request.headers.get("x-forwarded-for") ?? "").split(",").map((part) => part.trim()).filter(Boolean);
  const address = forwarded[Math.max(0, forwarded.length - hops)] || request.headers.get("x-real-ip")?.trim() || "unknown";
  return address.slice(0, 80);
}

export function checkRateLimit(key: string, limit: number, windowMs: number, blockMs = windowMs) {
  const now = Date.now();
  const store = buckets();
  const existing = store.get(key);
  if (existing?.blockedUntil && existing.blockedUntil > now) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((existing.blockedUntil - now) / 1000)) };
  }
  const bucket = !existing || existing.resetAt <= now
    ? { attempts: 0, resetAt: now + windowMs, blockedUntil: 0 }
    : existing;
  bucket.attempts += 1;
  if (bucket.attempts > limit) bucket.blockedUntil = now + blockMs;
  store.delete(key); // re-insert so busy keys are the last to be evicted
  store.set(key, bucket);

  // shortcut: counters live in this process only (several processes would each keep their own); move to MySQL if the app runs on more than one.
  if (Math.abs(now - sweptAt) >= SWEEP_EVERY_MS) {
    sweptAt = now;
    for (const [storedKey, value] of store) if (value.resetAt <= now && value.blockedUntil <= now) store.delete(storedKey);
  }
  while (store.size > MAX_BUCKETS) store.delete(store.keys().next().value as string);
  return bucket.blockedUntil > now
    ? { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((bucket.blockedUntil - now) / 1000)) }
    : { allowed: true, retryAfterSeconds: 0 };
}

export function rateLimitResponse(retryAfterSeconds: number) {
  return Response.json(
    { error: "Too many attempts. Please wait and try again." },
    { status: 429, headers: { "retry-after": String(retryAfterSeconds), "cache-control": "no-store" } },
  );
}
