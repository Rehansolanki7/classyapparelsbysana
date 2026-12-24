import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, afterEach, mock } from "node:test";
import { POST as passwordLogin } from "../app/api/auth/password/login/route";
import { checkRateLimit, clientAddress } from "../lib/rate-limit";
import { closeDbPool } from "./helpers/db-guard";

const withHeaders = (headers: Record<string, string>) => new Request("https://example.com", { headers });

// The login route opens a database pool when DB_* is set; close it so this file can exit.
after(closeDbPool);

afterEach(() => {
  delete process.env.TRUSTED_PROXY_HOPS;
  mock.timers.reset();
  global.classyApparelsRateLimits?.clear();
});

test("rate limiting blocks requests after the configured attempt count", () => {
  global.classyApparelsRateLimits?.clear();
  assert.equal(checkRateLimit("test-key", 2, 60_000).allowed, true);
  assert.equal(checkRateLimit("test-key", 2, 60_000).allowed, true);
  const blocked = checkRateLimit("test-key", 2, 60_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);
});

test("the address our proxy appended is used, not the one the visitor supplied", () => {
  assert.equal(clientAddress(withHeaders({ "x-forwarded-for": "1.2.3.4, 203.0.113.10" })), "203.0.113.10");
});

test("a visitor cannot change their address by sending their own X-Forwarded-For", () => {
  const first = clientAddress(withHeaders({ "x-forwarded-for": "9.9.9.9, 203.0.113.10" }));
  const second = clientAddress(withHeaders({ "x-forwarded-for": "8.8.8.8, 203.0.113.10" }));
  assert.equal(first, second);
});

test("TRUSTED_PROXY_HOPS=2 skips a CDN hop in front of the proxy", () => {
  process.env.TRUSTED_PROXY_HOPS = "2";
  assert.equal(clientAddress(withHeaders({ "x-forwarded-for": "1.2.3.4, 203.0.113.10, 198.51.100.7" })), "203.0.113.10");
});

test("an invalid TRUSTED_PROXY_HOPS value means one proxy", () => {
  for (const value of ["abc", "0", "-2", ""]) {
    process.env.TRUSTED_PROXY_HOPS = value;
    assert.equal(clientAddress(withHeaders({ "x-forwarded-for": "203.0.113.10, 198.51.100.7" })), "198.51.100.7", `value "${value}"`);
  }
});

test("without X-Forwarded-For the real-IP header is used, then unknown", () => {
  assert.equal(clientAddress(withHeaders({ "x-real-ip": "203.0.113.20" })), "203.0.113.20");
  assert.equal(clientAddress(withHeaders({})), "unknown");
});

test("expired buckets are swept even when the store is small", () => {
  mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  for (let i = 0; i < 10; i += 1) checkRateLimit(`old-${i}`, 5, 1_000);
  mock.timers.tick(2 * 60 * 1000);
  checkRateLimit("fresh", 5, 1_000);
  assert.equal(global.classyApparelsRateLimits?.size, 1);
});

test("the store never holds more than 20,000 buckets", () => {
  for (let i = 0; i < 25_000; i += 1) checkRateLimit(`flood-${i}`, 5, 60_000);
  assert.ok((global.classyApparelsRateLimits?.size ?? 0) <= 20_000);
});

test("password login is limited per account even when every attempt comes from a new address", async () => {
  mock.method(console, "info", () => undefined);
  const email = `victim-${randomUUID()}@example.test`;
  const attempt = (n: number) => passwordLogin(new Request("https://example.com/api/auth/password/login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `203.0.113.${n}` },
    body: JSON.stringify({ email, password: "wrong-password" }),
  }));
  for (let n = 1; n <= 10; n += 1) assert.equal((await attempt(n)).status, 400, `attempt ${n}`);
  assert.equal((await attempt(11)).status, 429);
});
