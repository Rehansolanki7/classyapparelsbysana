import { timingSafeEqual } from "node:crypto";

/** Scheduled-job callers send `Authorization: Bearer <RETENTION_JOB_SECRET>`; the one secret covers every job route. */
export function jobAuthorized(request: Request) {
  const configured = process.env.RETENTION_JOB_SECRET?.trim();
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!configured || !supplied) return false;
  const left = Buffer.from(configured);
  const right = Buffer.from(supplied);
  return left.length === right.length && timingSafeEqual(left, right);
}
