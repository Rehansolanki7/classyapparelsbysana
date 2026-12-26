import { rejectUnlessAdmin } from "../../../../lib/admin-auth";
import { syncInstagramPosts } from "../../../../lib/instagram";

export async function POST(request: Request) {
  const rejected = await rejectUnlessAdmin(request);
  if (rejected) return rejected;
  const result = await syncInstagramPosts();
  if (result.status === "not_configured") return Response.json({ error: "Instagram is not connected yet", code: "INSTAGRAM_NOT_CONFIGURED" }, { status: 503 });
  if (result.status === "failed") return Response.json({ error: "Instagram sync failed. Reconnect the account and try again." }, { status: 502 });
  return Response.json({ imported: result.imported, checked: result.checked });
}
