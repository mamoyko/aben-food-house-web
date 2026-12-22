import { Suspense } from "react";
import { removeMenuItem, toggleAvailable } from "@/app/actions";
import { requireOwner } from "@/lib/auth";
import { getMenuItem, listMenu } from "@/lib/data";
import { peso } from "@/lib/format";
import MenuForm from "./MenuForm";
import Link from "next/link";

export default function MenuPage({ searchParams }: PageProps<"/owner/menu">) {
  return (
    <Suspense fallback={<p className="text-stone-500">Loading menu…</p>}>
      <Menu searchParams={searchParams} />
    </Suspense>
  );
}

async function Menu({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireOwner();
  const sp = await searchParams;
  const editing = sp.edit ? getMenuItem(Number(sp.edit)) : undefined;
  const menu = listMenu();
  const categories = [...new Set(menu.map((m) => m.category))];
  return (
    <div className="grid gap-6 md:grid-cols-[1fr_320px]">
      <section className="space-y-3">
        <h1 className="text-2xl font-bold">Menu</h1>
        {menu.length === 0 && <p className="card text-stone-600">No items yet. Add your first dish on the right.</p>}
        <ul className="space-y-2">
          {menu.map((m) => (
            <li key={m.id} className={`card flex flex-wrap items-center gap-3 ${m.available ? "" : "opacity-60"}`}>
              <div className="min-w-40 flex-1">
                <div className="font-medium">
                  {m.name} <span className="text-xs font-normal text-stone-500">· {m.category}</span>
                </div>
                {m.description && <div className="text-sm text-stone-600">{m.description}</div>}
                <div className="text-sm font-semibold">{peso(m.price_cents)}</div>
              </div>
              <form action={toggleAvailable}>
                <input type="hidden" name="id" value={m.id} />
                <input type="hidden" name="available" value={m.available ? "0" : "1"} />
                <button className="btn-outline text-sm">{m.available ? "Mark sold out" : "Mark available"}</button>
              </form>
              <Link href={`/owner/menu?edit=${m.id}`} className="btn-outline text-sm">
                Edit
              </Link>
              <form action={removeMenuItem}>
                <input type="hidden" name="id" value={m.id} />
                <button className="text-sm text-red-600 hover:underline">Delete</button>
              </form>
            </li>
          ))}
        </ul>
      </section>
      <aside>
        <MenuForm key={editing?.id ?? "new"} item={editing} categories={categories} />
      </aside>
    </div>
  );
}
