import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getDb } from "../db";
import { emailOtps, users } from "../db/schema";
import { mailConfigured, sendLoginCodeEmail } from "./email";
import { affected } from "./orders";
import { hashPassword, passwordProblem, verifyPassword } from "./passwords";

export type AppUser = {
  id: string;
  email: string;
  name: string;
  role: "owner" | "admin" | "customer";
  sessionVersion: number;
  /** True only after the private administrator access key and email PIN both pass. */
  adminAuthenticated: boolean;
};
export const SESSION_COOKIE = "classy_apparels_session";
export const ADMIN_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24;
const CUSTOMER_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
export type EmailCodePurpose = "sign_in" | "recovery" | "privacy_delete" | "admin_access";

function dbTime(date = new Date()) {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase().slice(0, 180);
}

function secret() {
  const value = process.env.AUTH_SECRET?.trim();
  if (!value || value.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");
  return new TextEncoder().encode(value);
}

function codeHash(email: string, code: string) {
  return createHash("sha256").update(`${email}:${code}:${process.env.AUTH_SECRET ?? ""}`).digest("hex");
}

export function ownerEmail() {
  return normalizeEmail(process.env.OWNER_EMAIL ?? "shop@classyapparelsbysana.com");
}

/**
 * Admin MFA deliberately has no fallback mailbox. A missing or malformed
 * owner email must leave the private workspace inaccessible rather than send
 * a PIN to a guessed/default address.
 */
function adminOwnerEmail() {
  const email = normalizeEmail(process.env.OWNER_EMAIL ?? "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("OWNER_EMAIL must be a valid owner mailbox");
  return email;
}

function sameSecret(left: string, right: string) {
  const leftDigest = createHash("sha256").update(left).digest();
  const rightDigest = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftDigest, rightDigest);
}

function adminAccessKey() {
  const value = process.env.ADMIN_ACCESS_KEY?.trim();
  if (!value || value.length < 32) throw new Error("ADMIN_ACCESS_KEY must be a private value of at least 32 characters");
  return value;
}

function adminAccessKeyVersion() {
  return createHash("sha256").update(adminAccessKey()).digest("base64url");
}

function assertAdminMfaConfigured() {
  const email = adminOwnerEmail();
  adminAccessKey();
  secret();
  if (!mailConfigured()) throw new Error("Administrator email verification is not configured");
  return email;
}

/** Validates factor one only. It never creates a browser session by itself. */
export async function signInAdministratorWithAccessKey(accessKey: string) {
  if (!sameSecret(accessKey, adminAccessKey())) throw new Error("That admin access key is not correct");
  return { id: "admin-access-key", email: adminOwnerEmail(), name: "", role: "owner", sessionVersion: 0, adminAuthenticated: true } satisfies AppUser;
}

export async function requestEmailCode(emailInput: string, purpose: EmailCodePurpose) {
  const email = normalizeEmail(emailInput);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address");
  const db = getDb();
  const tenMinutesAgo = dbTime(new Date(Date.now() - 10 * 60 * 1000));
  const recent = await db.select({ id: emailOtps.id }).from(emailOtps).where(and(eq(emailOtps.email, email), eq(emailOtps.purpose, purpose), gt(emailOtps.createdAt, tenMinutesAgo))).orderBy(desc(emailOtps.id)).limit(4);
  if (recent.length >= 3) throw new Error("Too many codes were requested. Please wait 10 minutes.");
  const code = randomInt(100000, 1000000).toString();
  const inserted = await db.insert(emailOtps).values({
    email,
    purpose,
    codeHash: codeHash(email, code),
    expiresAt: dbTime(new Date(Date.now() + 10 * 60 * 1000)),
  });
  try {
    await sendLoginCodeEmail(email, code, purpose);
  } catch (error) {
    await db.delete(emailOtps).where(eq(emailOtps.id, inserted[0].insertId));
    throw error;
  }
  return { email };
}

async function consumeEmailCode(emailInput: string, codeInput: string, purpose: EmailCodePurpose) {
  const email = normalizeEmail(emailInput);
  const code = codeInput.replace(/\D/g, "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) throw new Error("Enter your email and the 6-digit code");
  const db = getDb();
  const [otp] = await db.select().from(emailOtps).where(and(eq(emailOtps.email, email), eq(emailOtps.purpose, purpose), isNull(emailOtps.usedAt), gt(emailOtps.expiresAt, dbTime()), lt(emailOtps.attempts, 5))).orderBy(desc(emailOtps.id)).limit(1);
  const expired = () => new Error("This code has expired. Request a new one.");
  if (!otp) throw expired();
  // Take one attempt in the database before comparing, so parallel guesses cannot exceed the limit of 5.
  const claimed = await db.update(emailOtps).set({ attempts: sql`${emailOtps.attempts} + 1` }).where(and(eq(emailOtps.id, otp.id), isNull(emailOtps.usedAt), lt(emailOtps.attempts, 5)));
  if (affected(claimed) !== 1) throw expired();
  if (!sameSecret(otp.codeHash, codeHash(email, code))) throw new Error("That code is not correct. Please try again.");
  const now = dbTime();
  // Only one caller can flip used_at from NULL, so a code can never be accepted twice.
  const used = await db.update(emailOtps).set({ usedAt: now }).where(and(eq(emailOtps.id, otp.id), isNull(emailOtps.usedAt)));
  if (affected(used) !== 1) throw expired();
  return { email, now };
}

export async function verifyEmailCode(emailInput: string, codeInput: string, purpose: Exclude<EmailCodePurpose, "admin_access">): Promise<AppUser> {
  const { email, now } = await consumeEmailCode(emailInput, codeInput, purpose);
  const db = getDb();
  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const role = email === ownerEmail() ? "owner" : (existing?.role ?? "customer");
  const id = existing?.id ?? crypto.randomUUID();
  if (existing) {
    await db.update(users).set({ role, emailVerifiedAt: now, lastLoginAt: now, updatedAt: now }).where(eq(users.id, existing.id));
  } else {
    await db.insert(users).values({ id, email, role, emailVerifiedAt: now, lastLoginAt: now, sessionVersion: 0 });
  }
  return { id, email, name: existing?.name ?? "", role, sessionVersion: existing?.sessionVersion ?? 0, adminAuthenticated: false };
}

/** Sends a PIN only after factor one succeeds and only to the configured owner. */
export async function requestAdministratorPin(accessKey: string) {
  await signInAdministratorWithAccessKey(accessKey);
  const email = assertAdminMfaConfigured();
  await requestEmailCode(email, "admin_access");
}

/** Returns an admin identity only when the access key and single-use PIN both pass. */
export async function verifyAdministratorWithPin(accessKey: string, code: string): Promise<AppUser> {
  const user = await signInAdministratorWithAccessKey(accessKey);
  const email = assertAdminMfaConfigured();
  await consumeEmailCode(email, code, "admin_access");
  return user;
}

function cleanedName(value: string | undefined) {
  return (value ?? "").trim().replace(/[<>]/g, "").slice(0, 120);
}

function validEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Creates (or upgrades an email-code account to) password sign-in only after
 * the customer proves control of the mailbox with a one-time code.
 */
export async function registerWithVerifiedEmail(emailInput: string, code: string, password: string, nameInput?: string): Promise<AppUser> {
  const email = normalizeEmail(emailInput);
  const name = cleanedName(nameInput);
  if (!validEmail(email)) throw new Error("Enter a valid email address");
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);
  const db = getDb();
  const verified = await verifyEmailCode(email, code, "sign_in");
  const now = dbTime();
  await db.update(users).set({ name, passwordHash: await hashPassword(password), lastLoginAt: now, updatedAt: now }).where(eq(users.id, verified.id));
  return { ...verified, name };
}

export async function signInWithPassword(emailInput: string, password: string): Promise<AppUser> {
  const email = normalizeEmail(emailInput);
  if (!validEmail(email) || !password) throw new Error("Email or password is incorrect.");
  const db = getDb();
  const [stored] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!stored || !(await verifyPassword(password, stored.passwordHash))) throw new Error("Email or password is incorrect.");
  const role = email === ownerEmail() ? "owner" : stored.role;
  const now = dbTime();
  await db.update(users).set({ role, lastLoginAt: now, updatedAt: now }).where(eq(users.id, stored.id));
  return { id: stored.id, email, name: stored.name, role, sessionVersion: stored.sessionVersion, adminAuthenticated: false };
}

/** Recovery remains email-code based so a forgotten password is never sent by email. */
export async function resetPasswordWithCode(emailInput: string, code: string, password: string): Promise<AppUser> {
  const email = normalizeEmail(emailInput);
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);
  const db = getDb();
  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!existing) throw new Error("No account was found for this email. Create an account instead.");
  const user = await verifyEmailCode(email, code, "recovery");
  const now = dbTime();
  await db.update(users).set({ passwordHash: await hashPassword(password), lastLoginAt: now, updatedAt: now }).where(eq(users.id, user.id));
  return { ...user, name: existing.name };
}

export async function setPasswordForCurrentUser(user: AppUser, password: string, currentPassword?: string) {
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);
  const db = getDb();
  const [stored] = await db.select({ id: users.id, passwordHash: users.passwordHash }).from(users).where(eq(users.id, user.id)).limit(1);
  if (!stored) throw new Error("Your account could not be found. Please sign in again.");
  if (stored.passwordHash && !(await verifyPassword(currentPassword ?? "", stored.passwordHash))) {
    throw new Error("Your current password is not correct.");
  }
  await db.update(users).set({ passwordHash: await hashPassword(password), updatedAt: dbTime() }).where(eq(users.id, user.id));
}

export async function signSession(user: AppUser) {
  const payload: { email: string; name: string; sessionVersion: number; adminAuthenticated: boolean; adminKeyVersion?: string } = { email: user.email, name: user.name, sessionVersion: user.sessionVersion, adminAuthenticated: user.adminAuthenticated };
  if (user.adminAuthenticated) payload.adminKeyVersion = adminAccessKeyVersion();
  const issuedAt = Math.floor(Date.now() / 1000);
  const maxAge = user.adminAuthenticated ? ADMIN_SESSION_MAX_AGE_SECONDS : CUSTOMER_SESSION_MAX_AGE_SECONDS;
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + maxAge)
    .sign(secret());
}

export async function currentUser(): Promise<AppUser | null> {
  try {
    // `cookies()` is request-scoped in Next. Treat a missing request context
    // exactly like an anonymous visitor instead of turning a public route or
    // a diagnostic invocation into a 500 response.
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, secret());
    if (typeof payload.sub !== "string" || typeof payload.email !== "string") return null;
    const email = normalizeEmail(payload.email);

    // An already-verified administrator session is intentionally independent
    // of customer-data queries. Its signature and the current key fingerprint
    // are checked, so this does not trust an arbitrary browser cookie.
    const adminAuthenticated = payload.adminAuthenticated === true && typeof payload.adminKeyVersion === "string" && sameSecret(payload.adminKeyVersion, adminAccessKeyVersion());
    if (adminAuthenticated && email === adminOwnerEmail()) {
      return {
        id: payload.sub,
        email,
        name: typeof payload.name === "string" ? payload.name : "",
        role: "owner",
        sessionVersion: 0,
        adminAuthenticated: true,
      };
    }

    const db = getDb();
    const [stored] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!stored) return null;
    if (typeof payload.sessionVersion !== "number" || payload.sessionVersion !== stored.sessionVersion) return null;
    // Never trust an old role embedded in a cookie. This makes removing someone
    // from the admin list take effect immediately, even on their existing device.
    const role = email === ownerEmail() ? "owner" : stored.role;
    return {
      id: stored.id,
      email,
      name: stored.name || (typeof payload.name === "string" ? payload.name : ""),
      role,
      sessionVersion: stored.sessionVersion,
      adminAuthenticated,
    };
  } catch {
    return null;
  }
}

export function sessionCookie(value: string, administrator = false) {
  return { name: SESSION_COOKIE, value, options: { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: administrator ? ADMIN_SESSION_MAX_AGE_SECONDS : CUSTOMER_SESSION_MAX_AGE_SECONDS } };
}

export function deleteSessionCookie() {
  return { name: SESSION_COOKIE, value: "", options: { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 0 } };
}

export function isAdmin(user: AppUser | null) {
  return Boolean(user?.adminAuthenticated && (user.role === "owner" || user.role === "admin"));
}
