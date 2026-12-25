import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getOrderByToken, getPaymentInfo, getSettings } from "@/lib/data";
import OrderTracker from "./OrderTracker";

export const metadata = { title: "Your order" };

export default function OrderStatusPage({ params, searchParams }: PageProps<"/order/[token]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-md space-y-4 p-4 pt-10">
          <div className="skeleton h-40" />
          <div className="skeleton h-56" />
        </div>
      }
    >
      <Status params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Status({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await params;
  const sp = await searchParams;
  await connection();
  const order = getOrderByToken(token);
  if (!order) notFound();
  return <OrderTracker order={order} shopName={getSettings().shop_name} justPlaced={sp.new === "1"} payment={getPaymentInfo()} />;
}
