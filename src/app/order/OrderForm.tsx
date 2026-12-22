"use client";

import { useActionState, useMemo, useState } from "react";
import { placeOrder, type PlaceOrderState } from "@/app/actions";
import { peso } from "@/lib/format";

type Item = { id: number; name: string; description: string; category: string; price_cents: number };

export default function OrderForm({ menu }: { menu: Item[] }) {
  const [cart, setCart] = useState<Record<number, number>>({});
  const [orderType, setOrderType] = useState<"dine-in" | "pickup">("dine-in");
  const [state, action, pending] = useActionState<PlaceOrderState, FormData>(placeOrder, {});

  const categories = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const m of menu) map.set(m.category, [...(map.get(m.category) ?? []), m]);
    return [...map.entries()];
  }, [menu]);

  const lines = menu.filter((m) => cart[m.id]).map((m) => ({ ...m, qty: cart[m.id] }));
  const total = lines.reduce((s, l) => s + l.qty * l.price_cents, 0);
  const count = lines.reduce((s, l) => s + l.qty, 0);

  const change = (id: number, d: number) =>
    setCart((c) => {
      const qty = Math.max(0, Math.min(50, (c[id] ?? 0) + d));
      const next = { ...c };
      if (qty === 0) delete next[id];
      else next[id] = qty;
      return next;
    });

  return (
    <form action={action} className="space-y-6">
      {categories.map(([cat, items]) => (
        <section key={cat}>
          <h2 className="mb-2 text-lg font-semibold text-brand">{cat}</h2>
          <ul className="space-y-2">
            {items.map((m) => (
              <li key={m.id} className="card flex items-center gap-3">
                <div className="flex-1">
                  <div className="font-medium">{m.name}</div>
                  {m.description && <div className="text-sm text-stone-600">{m.description}</div>}
                  <div className="text-sm font-semibold">{peso(m.price_cents)}</div>
                </div>
                <div className="flex items-center gap-2">
                  {cart[m.id] ? (
                    <>
                      <button type="button" aria-label={`Remove one ${m.name}`} onClick={() => change(m.id, -1)} className="btn-outline h-9 w-9 p-0 text-lg">
                        −
                      </button>
                      <span className="w-6 text-center font-semibold">{cart[m.id]}</span>
                    </>
                  ) : null}
                  <button type="button" aria-label={`Add ${m.name}`} onClick={() => change(m.id, 1)} className="btn-primary h-9 w-9 p-0 text-lg">
                    +
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {count > 0 && (
        <section className="card space-y-3">
          <h2 className="text-lg font-semibold">Your order</h2>
          <ul className="space-y-1 text-sm">
            {lines.map((l) => (
              <li key={l.id} className="flex justify-between">
                <span>
                  {l.qty} × {l.name}
                </span>
                <span>{peso(l.qty * l.price_cents)}</span>
              </li>
            ))}
          </ul>
          <div className="flex justify-between border-t pt-2 font-semibold">
            <span>Total (pay cash)</span>
            <span>{peso(total)}</span>
          </div>

          <label className="block text-sm">
            Your name *
            <input name="customer_name" required maxLength={80} className="input mt-1" autoComplete="name" />
          </label>
          <label className="block text-sm">
            Mobile number (optional)
            <input name="phone" maxLength={30} inputMode="tel" className="input mt-1" autoComplete="tel" />
          </label>
          <div className="flex gap-2 text-sm">
            {(["dine-in", "pickup"] as const).map((t) => (
              <label key={t} className={`btn flex-1 cursor-pointer border ${orderType === t ? "border-brand bg-orange-50" : "border-stone-300 bg-white"}`}>
                <input type="radio" name="order_type" value={t} checked={orderType === t} onChange={() => setOrderType(t)} className="sr-only" />
                {t === "dine-in" ? "Dine in" : "Pick up"}
              </label>
            ))}
          </div>
          {orderType === "dine-in" && (
            <label className="block text-sm">
              Table number (optional)
              <input name="table_no" maxLength={20} className="input mt-1" />
            </label>
          )}
          <label className="block text-sm">
            Note for the kitchen (optional)
            <textarea name="note" maxLength={300} rows={2} className="input mt-1" placeholder="e.g. less spicy, no onions" />
          </label>
          <input type="hidden" name="cart" value={JSON.stringify(lines.map((l) => ({ id: l.id, qty: l.qty })))} />
          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
        </section>
      )}

      <div className="fixed inset-x-0 bottom-0 border-t bg-white/95 p-3 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <div className="flex-1 text-sm">
            {count > 0 ? (
              <>
                <div className="font-semibold">{peso(total)}</div>
                <div className="text-stone-600">{count} item{count > 1 ? "s" : ""} · cash on serving</div>
              </>
            ) : (
              <span className="text-stone-500">Your cart is empty</span>
            )}
          </div>
          <button type="submit" disabled={count === 0 || pending} className="btn-primary px-6 py-3">
            {pending ? "Sending…" : "Place order"}
          </button>
        </div>
      </div>
    </form>
  );
}
