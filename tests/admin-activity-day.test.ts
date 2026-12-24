import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { activityDayInIndia, activityLabel, formatActivityTime, hasPlainLabel, humanizeEventType, matchesActivityDay } from "../lib/admin-activity";

test("activity days follow India time, so 18:30 UTC is already the next day", () => {
  assert.equal(activityDayInIndia("2026-12-24 18:29:59"), "2026-12-24");
  assert.equal(activityDayInIndia("2026-12-24 18:30:00"), "2026-12-25");
  assert.equal(activityDayInIndia("not a date"), "");
});

test("the day filter keeps only the chosen India day, and an empty day means all days", () => {
  assert.equal(matchesActivityDay("2026-12-24 18:30:00", "2026-12-25"), true);
  assert.equal(matchesActivityDay("2026-12-24 18:30:00", "2026-12-24"), false);
  assert.equal(matchesActivityDay("2026-12-24 18:30:00", ""), true);
});

test("activity timestamps are shown in India time", () => {
  assert.match(formatActivityTime("2026-12-24 18:30:00"), /^25 Dec 2026, .+ IST$/);
});

test("event names become readable labels without repeated words", () => {
  assert.equal(activityLabel("auth.account_created"), "New customer account");
  assert.equal(activityLabel("admin.mfa_sign_in_succeeded"), "Admin signed in");
  assert.equal(humanizeEventType("checkout.checkout_new_thing"), "Checkout new thing");
  assert.equal(activityLabel("checkout.checkout_new_thing"), "Checkout new thing");
});

test("every event recorded in the source code has a plain-language label", async () => {
  const root = new URL("../", import.meta.url);
  const found = new Set<string>();
  for (const dir of ["app", "lib"]) {
    for (const file of await readdir(new URL(`${dir}/`, root), { recursive: true })) {
      if (!/\.tsx?$/.test(file)) continue;
      const source = await readFile(new URL(`${dir}/${file}`, root), "utf8");
      for (const line of source.split("\n").filter((item) => item.includes("eventType:"))) {
        for (const [, eventType] of line.matchAll(/"([a-z_]+\.[a-z_]+)"/g)) found.add(eventType);
      }
    }
  }
  assert.ok(found.size > 40, `expected to find the recorded events, found ${found.size}`);
  assert.deepEqual([...found].filter((eventType) => !hasPlainLabel(eventType)), []);
});
