import { isOwner } from "@/lib/auth";
import { exportOrdersCsvRows } from "@/lib/data";

function csvCell(v: string | number): string {
  const s = String(v ?? "");
  // Guard against spreadsheet formula injection from customer-typed names/notes.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export async function GET(req: Request) {
  if (!(await isOwner())) return new Response("Sign in first", { status: 401 });
  const url = new URL(req.url);
  const isDate = (v: string | null) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const from = isDate(url.searchParams.get("from")) ? url.searchParams.get("from")! : "1970-01-01";
  const to = isDate(url.searchParams.get("to")) ? url.searchParams.get("to")! : "9999-12-31";
  const rows = exportOrdersCsvRows(from, to);
  const header = ["Order #", "Time (PH)", "Customer", "Phone", "Type", "Table", "Status", "Total (PHP)", "Items"];
  const body = rows.map((r) =>
    [r.id, r.local_time, r.customer_name, r.phone, r.order_type, r.table_no, r.status, (r.total_cents / 100).toFixed(2), r.items]
      .map(csvCell)
      .join(","),
  );
  return new Response([header.join(","), ...body].join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="aben-foodhouse-orders-${from === "1970-01-01" ? "all" : from}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
