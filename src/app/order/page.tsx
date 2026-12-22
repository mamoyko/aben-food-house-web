import { Suspense } from "react";
import { connection } from "next/server";
import { listMenu } from "@/lib/data";
import { SHOP_NAME } from "@/lib/shop";
import OrderForm from "./OrderForm";

export const metadata = { title: `Menu · ${SHOP_NAME}` };

export default function OrderPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 p-4 pb-40">
      <header className="mb-4">
        <h1 className="text-2xl font-bold">{SHOP_NAME}</h1>
        <p className="text-sm text-stone-600">Tap + to add items. Payment is cash only.</p>
      </header>
      <Suspense fallback={<p className="text-stone-500">Loading menu…</p>}>
        <Menu />
      </Suspense>
    </main>
  );
}

async function Menu() {
  await connection();
  const menu = listMenu(true);
  if (menu.length === 0) return <p className="card text-stone-600">The menu is not ready yet. Please check back soon.</p>;
  return <OrderForm menu={menu} />;
}
