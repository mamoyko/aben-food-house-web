import { Suspense } from "react";
import { connection } from "next/server";
import { LogOut } from "lucide-react";
import { logout } from "@/app/actions";
import { getSettings } from "@/lib/data";
import OwnerNav from "@/components/owner/OwnerNav";
import AcceptingToggle from "@/components/owner/AcceptingToggle";

export default function OwnerLayout({ children }: LayoutProps<"/owner">) {
  return (
    <div className="flex min-h-dvh flex-1">
      <aside className="no-print sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-white/70 p-4 backdrop-blur lg:flex">
        <div className="banig mb-6 rounded-3xl px-4 py-5 text-white">
          <div className="text-xs font-semibold uppercase tracking-wider text-white/70">Owner</div>
          <Suspense fallback={<div className="h-6 w-32 rounded bg-white/20" />}>
            <ShopName />
          </Suspense>
        </div>
        <OwnerNav variant="side" />
        <form action={logout} className="mt-auto">
          <button className="btn w-full justify-start px-3 text-ink-soft hover:bg-cream-2 hover:text-ink">
            <LogOut className="size-4" /> Sign out
          </button>
        </form>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 border-b border-line bg-cream/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1 lg:hidden">
              <Suspense fallback={<div className="h-6 w-32 rounded bg-cream-2" />}>
                <ShopName small />
              </Suspense>
            </div>
            <div className="hidden flex-1 lg:block" />
            <Suspense fallback={<div className="h-9 w-40 rounded-full bg-cream-2" />}>
              <Accepting />
            </Suspense>
            <form action={logout} className="lg:hidden">
              <button aria-label="Sign out" className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-cream-2">
                <LogOut className="size-4" />
              </button>
            </form>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-28 lg:pb-10">{children}</main>
        <OwnerNav variant="bottom" />
      </div>
    </div>
  );
}

async function ShopName({ small }: { small?: boolean }) {
  await connection();
  const name = getSettings().shop_name;
  return small ? <div className="truncate font-display text-lg font-bold">{name}</div> : <div className="font-display text-xl font-bold leading-tight">{name}</div>;
}

async function Accepting() {
  await connection();
  return <AcceptingToggle accepting={getSettings().accepting_orders} />;
}
