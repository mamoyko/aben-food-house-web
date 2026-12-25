import { Suspense } from "react";
import { connection } from "next/server";
import { getSettings, listMenu, popularItemIds } from "@/lib/data";
import { avatarUrl, currentCustomer } from "@/lib/customer";
import { discordEnabled } from "@/lib/discord";
import OrderApp from "./OrderApp";

export const metadata = { title: "Menu" };

export default function OrderPage({ searchParams }: PageProps<"/order">) {
  return (
    <Suspense fallback={<MenuSkeleton />}>
      <Menu searchParams={searchParams} />
    </Suspense>
  );
}

async function Menu({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const sp = await searchParams;
  const settings = getSettings();
  const menu = listMenu();
  const popular = popularItemIds(3);
  const c = await currentCustomer();
  const customer = c ? { name: c.display_name || c.username, username: c.username, avatar: avatarUrl(c) } : null;
  const signin = typeof sp.signin === "string" ? sp.signin : null;
  return <OrderApp menu={menu} popular={popular} settings={settings} customer={customer} discord={discordEnabled()} signin={signin} />;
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
