import { Suspense } from "react";
import { connection } from "next/server";
import { getSettings, listMenu, popularItemIds } from "@/lib/data";
import OrderApp from "./OrderApp";

export const metadata = { title: "Menu" };

export default function OrderPage() {
  return (
    <Suspense fallback={<MenuSkeleton />}>
      <Menu />
    </Suspense>
  );
}

async function Menu() {
  await connection();
  const settings = getSettings();
  const menu = listMenu();
  const popular = popularItemIds(3);
  return <OrderApp menu={menu} popular={popular} settings={settings} />;
}

function MenuSkeleton() {
  return (
    <div className="flex-1">
      <div className="banig h-44" />
      <div className="mx-auto max-w-3xl space-y-4 px-4 pt-6">
        <div className="skeleton h-12" />
        <div className="flex gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-9 w-24 rounded-full" />
          ))}
        </div>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-28" />
        ))}
      </div>
    </div>
  );
}
