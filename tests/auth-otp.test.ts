import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { after, describe, test } from "node:test";
import { eq, like } from "drizzle-orm";
import { getDb } from "../db";
import { emailOtps, users } from "../db/schema";
import { requestEmailCode, verifyEmailCode } from "../lib/auth";
import { closeDbPool, dbTestsEnabled, dbTime, disableOutgoingMail } from "./helpers/db-guard";

const enabled = dbTestsEnabled();
const tag = randomUUID().slice(0, 8);
const emailFor = (name: string) => `${name}-${tag}@otp-test.example`;
const future = () => dbTime(new Date(Date.now() + 10 * 60 * 1000));
process.env.AUTH_SECRET = "otp-test-secret";
const hashFor = (email: string, code: string) => createHash("sha256").update(`${email}:${code}:otp-test-secret`).digest("hex");

async function seedCodes(email: string, purpose: "sign_in" | "admin_access", count: number) {
  for (let i = 0; i < count; i += 1) {
    await getDb().insert(emailOtps).values({ email, purpose, codeHash: "0".repeat(64), expiresAt: future() });
  }
}

async function seedCode(email: string, code: string) {
  const inserted = await getDb().insert(emailOtps).values({ email, purpose: "sign_in", codeHash: hashFor(email, code), expiresAt: future() });
  return inserted[0].insertId;
}

describe("email one-time codes", { skip: !enabled && "needs RUN_DB_TESTS=1 and a local *test* database" }, () => {
  disableOutgoingMail();
  after(async () => {
    if (enabled) {
      await getDb().delete(emailOtps).where(like(emailOtps.email, `%-${tag}@otp-test.example`));
      await getDb().delete(users).where(like(users.email, `%-${tag}@otp-test.example`));
    }
    await closeDbPool();
  });

  test("public sign-in code requests cannot lock the owner out of admin codes", async () => {
    const owner = emailFor("owner-a");
    await seedCodes(owner, "sign_in", 3);
    // Mail is disabled, so reaching the mail step proves the request limit did not trigger.
    await assert.rejects(requestEmailCode(owner, "admin_access"), /Email is not configured/);
  });

  test("three recent codes for the same purpose still block a fourth request", async () => {
    const owner = emailFor("owner-b");
    await seedCodes(owner, "admin_access", 3);
    await assert.rejects(requestEmailCode(owner, "admin_access"), /Too many codes/);
  });

  test("parallel wrong guesses stop at five attempts and the right code is then refused", async () => {
    const email = emailFor("guess");
    const id = await seedCode(email, "123456");
    const guesses = Array.from({ length: 40 }, (_, i) => String(100000 + i));
    await Promise.all(guesses.map((guess) => verifyEmailCode(email, guess, "sign_in").catch(() => null)));
    const [row] = await getDb().select().from(emailOtps).where(eq(emailOtps.id, id));
    assert.equal(row.attempts, 5);
    await assert.rejects(verifyEmailCode(email, "123456", "sign_in"), /expired/);
  });

  test("a correct code can be used only once, even when submitted in parallel", async () => {
    const email = emailFor("reuse");
    await getDb().insert(users).values({ id: randomUUID(), email, role: "customer", sessionVersion: 0 });
    await seedCode(email, "654321");
    const results = await Promise.allSettled(Array.from({ length: 6 }, () => verifyEmailCode(email, "654321", "sign_in")));
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  });
});
