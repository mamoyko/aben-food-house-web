import { Suspense } from "react";
import { requireOwner } from "@/lib/auth";
import { listOrders, todaySummary } from "@/lib/data";
import { discordBotEnabled } from "@/lib/discord";
import OrdersBoard from "@/components/owner/OrdersBoard";

export const metadata = { title: "Orders" };

export default function OrdersPage({ searchParams }: PageProps<"/owner">) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="skeleton h-10 w-48" />
          <div className="grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-64" />
            ))}
          </div>
        </div>
      }
    >
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}

async function Orders({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireOwner();
  const sp = await searchParams;
  const view = sp.view === "done" ? "done" : "open";
  const orders = listOrders(view);
  return <OrdersBoard view={view} orders={orders} summary={todaySummary()} botReady={discordBotEnabled()} />;
}
