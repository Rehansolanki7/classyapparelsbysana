import { jobAuthorized } from "../../../../lib/job-auth";
import { syncInstagramPosts } from "../../../../lib/instagram";

export async function POST(request: Request) {
  if (!jobAuthorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const result = await syncInstagramPosts();
  // Not connected yet is a normal state, so the scheduler should not see an error.
  return Response.json({ ok: result.status !== "failed", ...result }, { status: result.status === "failed" ? 502 : 200, headers: { "cache-control": "no-store" } });
}
