import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Banknote, Smartphone, UtensilsCrossed } from "lucide-react";
import { getSettings } from "@/lib/data";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <section className="banig relative overflow-hidden px-6 pt-16 pb-24 text-white">
        <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-turmeric/30 blur-3xl" />
        <div className="relative mx-auto max-w-md text-center">
          <div className="mx-auto mb-5 grid size-16 animate-fade-up place-items-center rounded-3xl bg-white/15 backdrop-blur">
            <UtensilsCrossed className="size-8" />
          </div>
          <Suspense fallback={<h1 className="text-4xl font-extrabold">Welcome</h1>}>
            <ShopTitle />
          </Suspense>
        </div>
      </section>
      <section className="mx-auto -mt-14 w-full max-w-md flex-1 px-5 pb-10">
        <div className="card animate-fade-up space-y-5 p-6 [animation-delay:120ms]">
          <ul className="space-y-3 text-sm">
            <li className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-2xl bg-clay-50 text-clay-600"><Smartphone className="size-5" /></span>
              Order from your phone, no app needed
            </li>
            <li className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-2xl bg-leaf-soft text-leaf"><UtensilsCrossed className="size-5" /></span>
              Dine in or pick up
            </li>
            <li className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-2xl bg-turmeric-soft text-clay-700"><Banknote className="size-5" /></span>
              Pay cash when your food is served
            </li>
          </ul>
          <Link href="/order" className="btn-primary group w-full py-3.5 text-base">
            See the menu
            <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
        <p className="mt-8 text-center">
          <Link href="/owner" className="text-xs font-medium text-ink-soft underline-offset-4 hover:underline">
            Owner sign-in
          </Link>
        </p>
      </section>
    </main>
  );
}

async function ShopTitle() {
  await connection();
  const s = getSettings();
  return (
    <>
      <h1 className="animate-fade-up text-4xl font-extrabold leading-tight sm:text-5xl">{s.shop_name}</h1>
      {s.tagline && <p className="mt-3 animate-fade-up text-white/85 [animation-delay:80ms]">{s.tagline}</p>}
    </>
  );
}
