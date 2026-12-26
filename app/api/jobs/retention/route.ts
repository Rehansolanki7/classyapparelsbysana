import { jobAuthorized } from "../../../../lib/job-auth";
import { runRetentionCleanup } from "../../../../lib/retention";

export async function POST(request: Request) {
  if (!jobAuthorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return Response.json({ ok: true, summary: await runRetentionCleanup() }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ error: "Retention cleanup did not complete." }, { status: 500 });
  }
}
