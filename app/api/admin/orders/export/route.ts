import { rejectUnlessAdmin } from "../../../../../lib/admin-auth";
import { buildOrdersCsv } from "../../../../../lib/admin-order-csv";
import { getAdminOrdersPage } from "../../../../../lib/admin-order-data";
import { isOrderFilter, parseOrderDateRange, type OrderFilter } from "../../../../../lib/admin-order-filters";
import { errorCode } from "../../../../../lib/logging";

export async function POST(request: Request) {
  const rejected = await rejectUnlessAdmin(request);
  if (rejected) return rejected;

  let payload: { scope?: unknown; filter?: unknown; search?: unknown; from?: unknown; to?: unknown };
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ error: "Invalid export request." }, { status: 400 });
    payload = body;
  } catch {
    return Response.json({ error: "Invalid export request." }, { status: 400 });
  }
  const { scope } = payload;
  if (scope !== "all" && scope !== "filtered") return Response.json({ error: "Invalid export scope." }, { status: 400 });
  let filter: { orderFilter: OrderFilter; search: string; from: string; to: string } | undefined;
  if (scope === "filtered") {
    if (typeof payload.filter !== "string" || !isOrderFilter(payload.filter) || typeof payload.search !== "string") {
      return Response.json({ error: "Invalid order filter or search." }, { status: 400 });
    }
    const from = payload.from ?? "";
    const to = payload.to ?? "";
    if (typeof from !== "string" || typeof to !== "string" || !parseOrderDateRange(from, to)) {
      return Response.json({ error: "Invalid order date range." }, { status: 400 });
    }
    filter = { orderFilter: payload.filter, search: payload.search, from, to };
  }

  try {
    const csv = await buildOrdersCsv(getAdminOrdersPage, filter);
    return new Response(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="orders-${scope}.csv"`,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Admin order export failed", errorCode(error));
    return Response.json({ error: "Could not export orders. Please try again." }, { status: 500 });
  }
}
