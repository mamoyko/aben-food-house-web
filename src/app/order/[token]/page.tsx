import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import AutoRefresh from "@/components/AutoRefresh";
import { getOrderByToken } from "@/lib/data";
import { localTime, peso, STATUS_LABEL } from "@/lib/format";
import { SHOP_NAME } from "@/lib/shop";

const MESSAGE: Record<string, string> = {
  new: "We received your order. The kitchen will start on it shortly.",
  preparing: "Your food is being prepared.",
  ready: "Your order is ready! Please pay cash at the counter.",
  completed: "Paid and done. Salamat po! Enjoy your meal.",
  cancelled: "This order was cancelled. Please ask our staff if this is a mistake.",
};

export default function OrderStatusPage({ params }: PageProps<"/order/[token]">) {
  return (
    <main className="mx-auto w-full max-w-md flex-1 p-4">
      <Suspense fallback={<p className="text-stone-500">Loading your order…</p>}>
        <Status params={params} />
      </Suspense>
    </main>
  );
}

async function Status({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await connection();
  const order = getOrderByToken(token);
  if (!order) notFound();
  const open = ["new", "preparing", "ready"].includes(order.status);
  return (
    <div className="space-y-4">
      {open && <AutoRefresh seconds={10} />}
      <h1 className="text-2xl font-bold">{SHOP_NAME}</h1>
      <div className="card space-y-2">
        <div className="text-sm text-stone-500">Order #{order.id} · {localTime(order.created_at)}</div>
        <div className="text-xl font-semibold">{STATUS_LABEL[order.status]}</div>
        <p>{MESSAGE[order.status]}</p>
      </div>
      <div className="card space-y-1 text-sm">
        <div className="mb-1 font-semibold">
          {order.customer_name} · {order.order_type === "pickup" ? "Pick up" : `Dine in${order.table_no ? `, table ${order.table_no}` : ""}`}
        </div>
        {order.items.map((i, idx) => (
          <div key={idx} className="flex justify-between">
            <span>
              {i.qty} × {i.name}
            </span>
            <span>{peso(i.qty * i.price_cents)}</span>
          </div>
        ))}
        <div className="flex justify-between border-t pt-2 font-semibold">
          <span>Total to pay in cash</span>
          <span>{peso(order.total_cents)}</span>
        </div>
        {order.note && <p className="pt-1 text-stone-600">Note: {order.note}</p>}
      </div>
      <p className="text-center text-sm text-stone-500">Keep this page open to see updates.</p>
      <Link href="/order" className="btn-outline w-full">
        Order more
      </Link>
    </div>
  );
}
