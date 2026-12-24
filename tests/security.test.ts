import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import LoginPage from "../app/login/page";
import { constantTimeEqual, hmacSha256Hex, isInternalPath, rejectCrossSite } from "../lib/security";

test("HMAC generation and constant-time comparison match known SHA-256 output", async () => {
  const signature = await hmacSha256Hex("key", "The quick brown fox jumps over the lazy dog");
  assert.equal(signature, "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8");
  assert.equal(constantTimeEqual(signature, signature.toUpperCase()), true);
  assert.equal(constantTimeEqual(signature, `${signature}0`), false);
  assert.equal(constantTimeEqual("", "not-empty"), false);
});

test("cross-site writes are rejected while same-origin writes are allowed", () => {
  const sameOrigin = new Request("https://classyapparelsbysana.com/api/test", { headers: { origin: "https://classyapparelsbysana.com" } });
  const attacker = new Request("https://classyapparelsbysana.com/api/test", { headers: { origin: "https://attacker.example" } });
  assert.equal(rejectCrossSite(sameOrigin), null);
  assert.equal(rejectCrossSite(attacker)?.status, 403);
});

test("the customer storefront never exposes an admin navigation link", async () => {
  const root = new URL("../", import.meta.url);
  const storefront = await readFile(new URL("app/storefront.tsx", root), "utf8");
  assert.doesNotMatch(storefront, /href=["']\/admin(?:["'?]|\/)/);
});

test("only plain same-site paths are accepted as redirect targets", () => {
  for (const safe of ["/", "/account", "/shop?size=m", "/products/sea-mist#reviews"]) assert.equal(isInternalPath(safe), true, safe);
  // Browsers read a backslash as a slash and drop tabs and newlines, so these all become //evil.example.
  for (const unsafe of ["//evil.example", "/\\evil.example", "/\t/evil.example", "/\n/evil.example", "/ /evil.example", "/\u0000/evil.example", "https://evil.example", "javascript:alert(1)", "evil.example", ""]) {
    assert.equal(isInternalPath(unsafe), false, JSON.stringify(unsafe));
  }
});

test("the sign-in page only passes a safe return_to on to the browser", async () => {
  const returnToFor = async (value: unknown) => {
    const page = await LoginPage({ searchParams: Promise.resolve({ return_to: value as string }) });
    return (page.props as { returnTo: string }).returnTo;
  };
  assert.equal(await returnToFor("/checkout?x=1"), "/checkout?x=1");
  for (const unsafe of ["/\\evil.example", "/\t/evil.example", "//evil.example", "https://evil.example", ["/shop", "/cart"], undefined]) {
    assert.equal(await returnToFor(unsafe), "/account", JSON.stringify(unsafe));
  }
});
