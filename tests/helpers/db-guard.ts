/**
 * DB-backed tests write and delete rows, so they only run when asked
 * (RUN_DB_TESTS=1) and only against a local database whose name contains "test".
 * Any other combination throws instead of silently touching real data.
 */
export function dbTestsEnabled() {
  if (process.env.RUN_DB_TESTS !== "1") return false;
  const host = process.env.DB_HOST?.trim() ?? "";
  const name = process.env.DB_NAME?.trim() ?? "";
  if (!/^(127\.0\.0\.1|localhost|::1)$/.test(host) || !/test/i.test(name)) {
    throw new Error(`Refusing to run DB tests against DB_HOST="${host}" DB_NAME="${name}". Use a local database whose name contains "test".`);
  }
  return true;
}

/** Test code must never be able to send a real email. */
export function disableOutgoingMail() {
  for (const name of ["SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "EMAIL_FROM"]) delete process.env[name];
}

export function dbTime(date = new Date()) {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

export async function closeDbPool() {
  await global.classyApparelsPool?.end();
  global.classyApparelsPool = undefined;
}
