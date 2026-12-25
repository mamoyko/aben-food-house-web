import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronRight, Receipt } from "lucide-react";
import { customerSignOut } from "@/app/actions";
import { avatarUrl, currentCustomer } from "@/lib/customer";
import { listCustomerOrders } from "@/lib/data";
import { discordEnabled, serverInvite } from "@/lib/discord";
import { localTime, peso, STATUS_LABEL } from "@/lib/format";
import { DiscordButton, DiscordMark } from "@/components/ui/Discord";

export const metadata = { title: "My orders" };

export default function MyOrdersPage() {
  return (
    <div className="flex-1 pb-10">
      <header className="banig px-5 pt-8 pb-20 text-white">
        <div className="mx-auto max-w-md">
          <Link href="/order" className="inline-flex items-center gap-1 text-sm text-white/80 hover:text-white">
            <ArrowLeft className="size-4" /> Back to the menu
          </Link>
          <h1 className="mt-3 text-3xl font-extrabold">My orders</h1>
        </div>
      </header>
      <main className="mx-auto -mt-12 max-w-md px-4">
        <Suspense fallback={<div className="skeleton h-64" />}>
          <Orders />
        </Suspense>
      </main>
    </div>
  );
}

async function Orders() {
  const customer = await currentCustomer();
  if (!customer) {
    return (
      <div className="card flex flex-col items-center gap-3 p-8 text-center">
        <div className="grid size-14 place-items-center rounded-full bg-[#eef0ff] text-[#5865F2]">
          <DiscordMark className="size-7" />
        </div>
        <h2 className="text-lg font-bold">Sign in to see your orders</h2>
        <p className="text-sm text-ink-soft">Orders you place while signed in with Discord are saved here. Guests can still order any time.</p>
        {discordEnabled() ? <DiscordButton next="/order/mine" /> : <p className="text-xs text-ink-soft">Discord sign-in isn&apos;t set up yet.</p>}
        <Link href="/order" className="text-sm font-semibold text-clay-600 hover:underline">
          Order as a guest
        </Link>
      </div>
    );
  }
  const orders = listCustomerOrders(customer.id);
  const avatar = avatarUrl(customer);
  return (
    <div className="space-y-4">
      <div className="card flex items-center gap-3 p-4">
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar} alt="" className="size-11 rounded-full" />
        ) : (
          <span className="grid size-11 place-items-center rounded-full bg-[#5865F2] text-white">
            <DiscordMark className="size-6" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate font-bold">{customer.display_name || customer.username}</div>
          <div className="truncate text-xs text-ink-soft">@{customer.username} on Discord</div>
        </div>
        <form action={customerSignOut}>
          <button className="btn-ghost px-3 py-1.5 text-xs">Sign out</button>
        </form>
      </div>
      {serverInvite() && (
        <a href={serverInvite()!} target="_blank" rel="noreferrer" className="card flex items-center gap-3 border-[#5865F2]/30 bg-[#eef0ff] p-4 text-sm text-[#3c45a5]" data-testid="server-invite">
          <DiscordMark className="size-5 shrink-0" />
          <span className="flex-1">Join our Discord server to get your invoices and payment QR by message.</span>
          <ChevronRight className="size-4" />
        </a>
      )}
      {orders.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 p-8 text-center">
          <Receipt className="size-8 text-clay-500" />
          <p className="font-semibold">No orders yet</p>
          <Link href="/order" className="btn-primary mt-2">
            See the menu
          </Link>
        </div>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden" data-testid="my-orders">
          {orders.map((o) => (
            <li key={o.id}>
              <Link href={`/order/${o.token}`} className="flex items-center gap-3 p-4 hover:bg-cream/60">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-display font-bold">#{o.id}</span>
                    <span className={`chip px-2 py-0.5 ${o.status === "cancelled" ? "bg-red-50 text-red-700" : o.status === "completed" ? "bg-leaf-soft text-leaf" : "bg-clay-50 text-clay-700"}`}>
                      {STATUS_LABEL[o.status]}
                    </span>
                  </div>
                  <div className="truncate text-xs text-ink-soft">
                    {localTime(o.created_at)} · {o.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}
                  </div>
                </div>
                <span className="font-bold tabular-nums">{peso(o.total_cents)}</span>
                <ChevronRight className="size-4 text-ink-soft" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
