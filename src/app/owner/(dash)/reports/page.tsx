import { Suspense } from "react";
import { Download, TrendingDown, TrendingUp } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { currentPeriodKeys, periodKeysBack, periodRange, salesReport, topAddons, topItems, type Period, type ReportRow } from "@/lib/data";
import { peso } from "@/lib/format";
import SalesChart from "@/components/owner/SalesChart";
import SegmentLinks from "@/components/owner/SegmentLinks";

export const metadata = { title: "Reports" };

const SPAN: Record<Period, number> = { day: 14, week: 12, month: 12 };
const NAME: Record<Period, { now: string; prev: string; unit: string }> = {
  day: { now: "Today", prev: "yesterday", unit: "Day" },
  week: { now: "This week", prev: "last week", unit: "Week (Mon–Sun)" },
  month: { now: "This month", prev: "last month", unit: "Month" },
};

function fmt(d: Date, o: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-PH", { timeZone: "UTC", ...o }).format(d);
}

function label(p: Period, key: string, short = false): string {
  if (p === "month") return fmt(new Date(`${key}-01T00:00:00Z`), short ? { month: "short" } : { month: "long", year: "numeric" });
  const d = new Date(`${key}T00:00:00Z`);
  if (p === "day") return short ? fmt(d, { month: "short", day: "numeric" }) : fmt(d, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const end = new Date(d.getTime() + 6 * 86400000);
  return short ? fmt(d, { month: "short", day: "numeric" }) : `${fmt(d, { month: "short", day: "numeric" })} – ${fmt(end, { month: "short", day: "numeric", year: "numeric" })}`;
}

const EMPTY = (period: string): ReportRow => ({ period, orders: 0, cash_cents: 0, open_cents: 0, cancelled: 0 });

export default function ReportsPage({ searchParams }: PageProps<"/owner/reports">) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="skeleton h-10 w-56" />
          <div className="grid gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-28" />
            ))}
          </div>
          <div className="skeleton h-72" />
        </div>
      }
    >
      <Reports searchParams={searchParams} />
    </Suspense>
  );
}

async function Reports({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireOwner();
  const sp = await searchParams;
  const period: Period = sp.by === "week" ? "week" : sp.by === "month" ? "month" : "day";
  const now = currentPeriodKeys();
  const all = new Map(salesReport(period).map((r) => [r.period, r]));
  const keys = periodKeysBack(period, now[period], SPAN[period]);
  const rows = keys.map((k) => all.get(k) ?? EMPTY(k));
  const validKey = typeof sp.p === "string" && /^\d{4}-\d{2}(-\d{2})?$/.test(sp.p) ? sp.p : now[period];
  const selected = all.get(validKey) ?? EMPTY(validKey);
  const prevKey = periodKeysBack(period, validKey, 2)[1];
  const prev = all.get(prevKey) ?? EMPTY(prevKey);
  const top = topItems(period, validKey);
  const addons = topAddons(period, validKey);
  const range = periodRange(period, validKey);
  const isCurrent = validKey === now[period];

  const avg = selected.orders ? Math.round(selected.cash_cents / selected.orders) : 0;
  const change = prev.cash_cents ? Math.round(((selected.cash_cents - prev.cash_cents) / prev.cash_cents) * 100) : null;
  const maxTop = Math.max(1, ...top.map((t) => t.qty));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h1 className="text-3xl font-extrabold">Sales</h1>
          <p className="text-sm text-ink-soft">Cash counts orders marked “Cash received”. Philippine time.</p>
        </div>
        <SegmentLinks
          id="report-period"
          active={period}
          items={[
            { key: "day", label: "Daily", href: "/owner/reports?by=day" },
            { key: "week", label: "Weekly", href: "/owner/reports?by=week" },
            { key: "month", label: "Monthly", href: "/owner/reports?by=month" },
          ]}
        />
      </div>

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card banig col-span-2 p-5 text-white lg:col-span-1" data-testid="card-cash">
          <div className="text-xs font-semibold uppercase tracking-wide text-white/75">{isCurrent ? NAME[period].now : label(period, validKey)}</div>
          <div className="mt-1 font-display text-3xl font-bold">{peso(selected.cash_cents)}</div>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-white/85">
            {change === null ? (
              `No sales ${NAME[period].prev} to compare`
            ) : (
              <>
                {change >= 0 ? <TrendingUp className="size-4" /> : <TrendingDown className="size-4" />}
                {change >= 0 ? "+" : ""}
                {change}% vs {isCurrent ? NAME[period].prev : "the one before"}
              </>
            )}
          </div>
        </div>
        <Stat label="Paid orders" value={String(selected.orders)} />
        <Stat label="Average order" value={peso(avg)} />
        <Stat label="Still open" value={selected.open_cents ? peso(selected.open_cents) : "—"} sub={selected.cancelled ? `${selected.cancelled} cancelled` : undefined} />
      </section>

      <section className="card p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Cash by {period}</h2>
          <a href={`/owner/reports/export?from=${range.from}&to=${range.to}`} className="btn-ghost px-4 py-2 text-xs">
            <Download className="size-4" /> Download orders (CSV)
          </a>
        </div>
        <SalesChart
          bars={[...rows].reverse().map((r) => ({
            key: r.period,
            label: label(period, r.period, true),
            full: label(period, r.period),
            value: r.cash_cents,
            href: `/owner/reports?by=${period}&p=${r.period}`,
          }))}
          selected={validKey}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-cream-2/60 text-left text-xs uppercase tracking-wide text-ink-soft">
              <tr>
                <th className="px-4 py-3">{NAME[period].unit}</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3 text-right">Cash</th>
                <th className="hidden px-4 py-3 text-right sm:table-cell">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.period} className={r.period === validKey ? "bg-clay-50" : "hover:bg-cream/60"}>
                  <td className="px-4 py-3">
                    <a href={`/owner/reports?by=${period}&p=${r.period}`} className="font-medium hover:text-clay-600">
                      {label(period, r.period)}
                    </a>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{r.orders}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{peso(r.cash_cents)}</td>
                  <td className="hidden px-4 py-3 text-right tabular-nums text-ink-soft sm:table-cell">{r.open_cents ? peso(r.open_cents) : "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-line bg-cream-2/60 font-semibold">
              <tr>
                <td className="px-4 py-3">Total shown</td>
                <td className="px-4 py-3 text-right tabular-nums">{rows.reduce((s, r) => s + r.orders, 0)}</td>
                <td className="px-4 py-3 text-right tabular-nums" data-testid="total-cash">{peso(rows.reduce((s, r) => s + r.cash_cents, 0))}</td>
                <td className="hidden sm:table-cell" />
              </tr>
            </tfoot>
          </table>
        </section>

        <section className="card p-5">
          <h2 className="text-lg font-bold">Best sellers</h2>
          <p className="mb-4 text-xs text-ink-soft">{label(period, validKey)}</p>
          {top.length === 0 ? (
            <p className="text-sm text-ink-soft">No paid orders in this period.</p>
          ) : (
            <ol className="space-y-3">
              {top.map((t, i) => (
                <li key={t.name} className="text-sm">
                  <div className="mb-1 flex justify-between gap-2">
                    <span className="font-semibold">
                      <span className="mr-2 text-ink-soft">{i + 1}</span>
                      {t.name}
                    </span>
                    <span className="tabular-nums text-ink-soft">
                      {t.qty} sold · {peso(t.sales_cents)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-cream-2">
                    <div className="h-full origin-left animate-fade-up rounded-full bg-gradient-to-r from-clay-500 to-turmeric" style={{ width: `${(t.qty / maxTop) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ol>
          )}
          {addons.length > 0 && (
            <div className="mt-6 border-t border-line pt-4" data-testid="top-addons">
              <h3 className="mb-2 font-sans text-sm font-bold">Add-ons sold</h3>
              <ul className="space-y-1.5 text-sm">
                {addons.map((a) => (
                  <li key={a.addon_name} className="flex justify-between gap-2">
                    <span>+ {a.addon_name}</span>
                    <span className="tabular-nums text-ink-soft">
                      {a.qty} · {peso(a.sales_cents)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card p-5">
      <div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{label}</div>
      <div className="mt-1 font-display text-2xl font-bold">{value}</div>
      {sub && <div className="mt-1 text-xs text-ink-soft">{sub}</div>}
    </div>
  );
}
