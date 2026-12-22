import { Suspense } from "react";
import Link from "next/link";
import AutoRefresh from "@/components/AutoRefresh";
import { updateOrderStatus } from "@/app/actions";
import { requireOwner } from "@/lib/auth";
import { listOrders, type OrderWithItems } from "@/lib/data";
import { localTime, peso, STATUS_LABEL, type OrderStatus } from "@/lib/format";

const NEXT: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  new: { status: "preparing", label: "Start preparing" },
  preparing: { status: "ready", label: "Mark ready" },
  ready: { status: "completed", label: "Cash received" },
};

const BADGE: Record<OrderStatus, string> = {
  new: "bg-red-100 text-red-700",
  preparing: "bg-amber-100 text-amber-800",
  ready: "bg-green-100 text-green-800",
  completed: "bg-stone-100 text-stone-600",
  cancelled: "bg-stone-100 text-stone-400 line-through",
};

export default function OrdersPage({ searchParams }: PageProps<"/owner">) {
  return (
    <Suspense fallback={<p className="text-stone-500">Loading orders…</p>}>
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}

async function Orders({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireOwner();
  const sp = await searchParams;
  const view = sp.view === "today" ? "today" : sp.view === "all" ? "all" : "open";
  const orders = listOrders(view);
  const tabs = [
    { v: "open", label: "Open orders" },
    { v: "today", label: "All today" },
    { v: "all", label: "History" },
  ];
  return (
    <div className="space-y-4">
      <AutoRefresh seconds={10} />
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-bold">Orders</h1>
        {tabs.map((t) => (
          <Link key={t.v} href={t.v === "open" ? "/owner" : `/owner?view=${t.v}`} className={`rounded-full px-3 py-1 text-sm ${view === t.v ? "bg-brand text-white" : "bg-white border"}`}>
            {t.label}
          </Link>
        ))}
      </div>
      {orders.length === 0 ? (
        <p className="card text-stone-600">{view === "open" ? "No open orders right now. New orders show up here by themselves." : "No orders yet."}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {orders.map((o) => (
            <OrderCard key={o.id} order={o} />
          ))}
        </div>
      )}
    </div>
  );
}

function OrderCard({ order: o }: { order: OrderWithItems }) {
  const next = NEXT[o.status];
  const open = ["new", "preparing", "ready"].includes(o.status);
  return (
    <div className="card flex flex-col gap-2" data-testid="order-card">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold">
            #{o.id} {o.customer_name}
          </div>
          <div className="text-xs text-stone-500">
            {localTime(o.created_at)} · {o.order_type === "pickup" ? "Pick up" : `Dine in${o.table_no ? `, table ${o.table_no}` : ""}`}
            {o.phone && ` · ${o.phone}`}
          </div>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[o.status]}`}>{STATUS_LABEL[o.status]}</span>
      </div>
      <ul className="text-sm">
        {o.items.map((i, idx) => (
          <li key={idx} className="flex justify-between">
            <span>
              {i.qty} × {i.name}
            </span>
            <span>{peso(i.qty * i.price_cents)}</span>
          </li>
        ))}
      </ul>
      {o.note && <p className="rounded bg-amber-50 p-2 text-sm">Note: {o.note}</p>}
      <div className="flex justify-between border-t pt-2 font-semibold">
        <span>Cash to collect</span>
        <span>{peso(o.total_cents)}</span>
      </div>
      {open && (
        <div className="flex gap-2">
          {next && (
            <form action={updateOrderStatus} className="flex-1">
              <input type="hidden" name="id" value={o.id} />
              <input type="hidden" name="status" value={next.status} />
              <button className="btn-primary w-full text-sm">{next.label}</button>
            </form>
          )}
          <form action={updateOrderStatus}>
            <input type="hidden" name="id" value={o.id} />
            <input type="hidden" name="status" value="cancelled" />
            <button className="btn-outline text-sm text-red-600">Cancel</button>
          </form>
        </div>
      )}
      {!open && (
        <form action={updateOrderStatus}>
          <input type="hidden" name="id" value={o.id} />
          <input type="hidden" name="status" value={o.status === "cancelled" ? "new" : "ready"} />
          <button className="text-xs text-stone-500 underline">{o.status === "cancelled" ? "Reopen order" : "Undo cash received"}</button>
        </form>
      )}
    </div>
  );
}
