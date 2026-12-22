"use client";

import { useActionState, useEffect, useRef } from "react";
import Link from "next/link";
import { saveMenu, type MenuFormState } from "@/app/actions";

type Item = { id: number; name: string; description: string; category: string; price_cents: number; available: number };

export default function MenuForm({ item, categories }: { item?: Item; categories: string[] }) {
  const [state, action, pending] = useActionState<MenuFormState, FormData>(saveMenu, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && !item) formRef.current?.reset();
  }, [state, item]);

  return (
    <form ref={formRef} action={action} className="card sticky top-4 space-y-3">
      <h2 className="text-lg font-semibold">{item ? "Edit item" : "Add item"}</h2>
      {item && <input type="hidden" name="id" value={item.id} />}
      <label className="block text-sm">
        Name *
        <input name="name" required maxLength={80} defaultValue={item?.name} className="input mt-1" placeholder="e.g. Pork Adobo" />
      </label>
      <label className="block text-sm">
        Price (₱) *
        <input name="price" required inputMode="decimal" defaultValue={item ? (item.price_cents / 100).toFixed(2) : ""} className="input mt-1" placeholder="120" />
      </label>
      <label className="block text-sm">
        Category
        <input name="category" list="categories" maxLength={40} defaultValue={item?.category} className="input mt-1" placeholder="e.g. Rice meals, Drinks" />
        <datalist id="categories">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </label>
      <label className="block text-sm">
        Description
        <textarea name="description" maxLength={300} rows={2} defaultValue={item?.description} className="input mt-1" />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="available" defaultChecked={item ? !!item.available : true} /> Available to order
      </label>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.ok && !item && <p className="text-sm text-green-700">Added to the menu.</p>}
      <div className="flex gap-2">
        <button className="btn-primary flex-1" disabled={pending}>
          {pending ? "Saving…" : item ? "Save changes" : "Add to menu"}
        </button>
        {item && (
          <Link href="/owner/menu" className="btn-outline">
            Cancel
          </Link>
        )}
      </div>
    </form>
  );
}
