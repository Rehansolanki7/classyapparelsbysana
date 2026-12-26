import { asc, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { instagramImports } from "../../../../db/schema";
import { rejectUnlessAdmin } from "../../../../lib/admin-auth";
import { createDraftFromImport } from "../../../../lib/instagram";
import { uploadUrl } from "../../../../lib/uploads";

export async function GET(request: Request) {
  const rejected = await rejectUnlessAdmin(request);
  if (rejected) return rejected;
  const db = getDb();
  const imports = await db.select().from(instagramImports).orderBy(asc(instagramImports.createdAt));
  return Response.json({
    imports: imports.map((item) => ({ ...item, imageUrl: item.imageKey ? uploadUrl(item.imageKey) : item.sourceUrl })),
  });
}

export async function POST(request: Request) {
  const rejected = await rejectUnlessAdmin(request);
  if (rejected) return rejected;
  const payload = (await request.json()) as { id?: number; action?: "create_draft" | "ignore" };
  if (!payload.id || !payload.action) return Response.json({ error: "Import and action are required" }, { status: 400 });
  const db = getDb();
  const [item] = await db.select().from(instagramImports).where(eq(instagramImports.id, payload.id)).limit(1);
  if (!item) return Response.json({ error: "Instagram item not found" }, { status: 404 });
  if (item.status !== "pending") return Response.json({ error: "This item has already been reviewed" }, { status: 409 });

  if (payload.action === "ignore") {
    await db.update(instagramImports).set({ status: "ignored" }).where(eq(instagramImports.id, item.id));
    return Response.json({ ok: true });
  }

  const productId = await createDraftFromImport(item);
  return Response.json({ productId }, { status: 201 });
}
