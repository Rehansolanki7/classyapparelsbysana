import assert from "node:assert/strict";
import test from "node:test";
import { isOrderDay, matchesOrderDateRange, parseOrderDateRange } from "../lib/admin-order-filters";

test("admin order dates must be real calendar days", () => {
  assert.equal(isOrderDay("2026-12-24"), true);
  assert.equal(isOrderDay("2024-02-29"), true);
  assert.equal(isOrderDay("2026-02-30"), false);
  assert.equal(isOrderDay("2026-1-5"), false);
  assert.equal(isOrderDay("24/12/2026"), false);
  assert.equal(isOrderDay(""), false);
  assert.deepEqual(parseOrderDateRange("", ""), { from: "", to: "" });
  assert.deepEqual(parseOrderDateRange("2026-12-01", "2026-12-31"), { from: "2026-12-01", to: "2026-12-31" });
  assert.equal(parseOrderDateRange("2026-12-31", "2026-12-01"), null);
  assert.equal(parseOrderDateRange("2026-13-01", ""), null);
});

test("order date filter uses the India calendar day, not UTC", () => {
  // Stored times are UTC: 18:30 UTC is 00:00 IST the next day.
  assert.equal(matchesOrderDateRange("2026-12-24 18:29:59", "2026-12-24", "2026-12-24"), true);
  assert.equal(matchesOrderDateRange("2026-12-24 18:30:00", "2026-12-24", "2026-12-24"), false);
  assert.equal(matchesOrderDateRange("2026-12-24 18:30:00", "2026-12-25", "2026-12-25"), true);
});

test("order date filter treats empty bounds as open-ended and rejects bad times", () => {
  assert.equal(matchesOrderDateRange("2020-01-01 00:00:00", "", ""), true);
  assert.equal(matchesOrderDateRange("2026-12-24 10:00:00", "2026-12-25", ""), false);
  assert.equal(matchesOrderDateRange("2026-12-24 10:00:00", "", "2026-12-23"), false);
  assert.equal(matchesOrderDateRange("not a date", "2026-12-24", ""), false);
});
