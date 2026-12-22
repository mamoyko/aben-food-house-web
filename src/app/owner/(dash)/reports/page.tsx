import { Suspense } from "react";
import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { currentPeriodKeys, salesReport, topItems, type Period } from "@/lib/data";
import { peso } from "@/lib/format";

const LIMIT: Record<Period, number> = { day: 31, week: 12, month: 12 };
const TITLE: Record<Period, string> = { day: "Daily", week: "Weekly", month: "Monthly" };

function label(p: Period, key: string): string {
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-PH", { timeZone: "UTC", ...o }).format(d);
  if (p === "month") return fmt(new Date(`${key}-01T00:00:00Z`), { month: "long", year: "numeric" });
  const d = new Date(`${key}T00:00:00Z`);
  if (p === "day") return fmt(d, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const end = new Date(d.getTime() + 6 * 86400000);
  return `${fmt(d, { month: "short", day: "numeric" })} – ${fmt(end, { month: "short", day: "numeric", year: "numeric" })}`;
}

export default function ReportsPage({ searchParams }: PageProps<"/owner/reports">) {
  return (
    <Suspense fallback={<p className="text-stone-500">Loading reports…</p>}>
      <Reports searchParams={searchParams} />
    </Suspense>
  );
}

async function Reports({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireOwner();
  const sp = await searchParams;
  const period: Period = sp.by === "week" ? "week" : sp.by === "month" ? "month" : "day";
  const now = currentPeriodKeys();
  const pick = (p: Period, key: string) => salesReport(p, LIMIT[p]).find((r) => r.period === key);
  const cards = [
    { title: "Today", row: pick("day", now.day) },
    { title: "This week", row: pick("week", now.week) },
    { title: "This month", row: pick("month", now.month) },
  ];
  const rows = salesReport(period, LIMIT[period]);
  const selected = typeof sp.p === "string" ? sp.p : now[period];
  const top = topItems(period, selected);
  const totalCash = rows.reduce((s, r) => s + r.cash_cents, 0);
  const totalOrders = rows.reduce((s, r) => s + r.orders, 0);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Sales reports</h1>
      <p className="text-sm text-stone-600">
        Cash counts orders marked “Cash received”. Open orders are not paid yet. Times are Philippine time.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.title} className="card" data-testid={`card-${c.title}`}>
            <div className="text-sm text-stone-500">{c.title}</div>
            <div className="text-2xl font-bold">{peso(c.row?.cash_cents ?? 0)}</div>
            <div className="text-xs text-stone-500">
              {c.row?.orders ?? 0} paid orders
              {c.row?.open_cents ? ` · ${peso(c.row.open_cents)} still open` : ""}
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        {(["day", "week", "month"] as Period[]).map((p) => (
          <Link key={p} href={`/owner/reports?by=${p}`} className={`rounded-full px-3 py-1 text-sm ${period === p ? "bg-brand text-white" : "border bg-white"}`}>
            {TITLE[p]}
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-left text-stone-500">
              <tr>
                <th className="p-3">{period === "day" ? "Day" : period === "week" ? "Week (Mon–Sun)" : "Month"}</th>
                <th className="p-3 text-right">Paid orders</th>
                <th className="p-3 text-right">Cash</th>
                <th className="p-3 text-right">Still open</th>
                <th className="p-3 text-right">Cancelled</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-3 text-stone-500">
                    No orders yet.
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.period} className={`border-t ${r.period === selected ? "bg-orange-50" : ""}`}>
                  <td className="p-3">
                    <Link href={`/owner/reports?by=${period}&p=${r.period}`} className="hover:underline">
                      {label(period, r.period)}
                    </Link>
                  </td>
                  <td className="p-3 text-right">{r.orders}</td>
                  <td className="p-3 text-right font-semibold">{peso(r.cash_cents)}</td>
                  <td className="p-3 text-right text-stone-500">{r.open_cents ? peso(r.open_cents) : "—"}</td>
                  <td className="p-3 text-right text-stone-500">{r.cancelled || "—"}</td>
                </tr>
              ))}
            </tbody>
            {rows.length > 0 && (
              <tfoot className="border-t bg-stone-50 font-semibold">
                <tr>
                  <td className="p-3">Total shown</td>
                  <td className="p-3 text-right">{totalOrders}</td>
                  <td className="p-3 text-right" data-testid="total-cash">{peso(totalCash)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        <div className="card">
          <h2 className="mb-2 font-semibold">Best sellers · {label(period, selected)}</h2>
          {top.length === 0 ? (
            <p className="text-sm text-stone-500">No paid orders in this period.</p>
          ) : (
            <ol className="space-y-1 text-sm">
              {top.map((t) => (
                <li key={t.name} className="flex justify-between gap-2">
                  <span>
                    {t.qty} × {t.name}
                  </span>
                  <span className="text-stone-600">{peso(t.sales_cents)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
