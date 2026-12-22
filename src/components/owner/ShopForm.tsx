"use client";

import { useActionState, useEffect, useState } from "react";
import { saveShop, type SettingsState } from "@/app/actions";
import { useToast } from "@/components/ui/Toast";

export default function ShopForm({ shopName, tagline }: { shopName: string; tagline: string }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveShop, {});
  const [name, setName] = useState(shopName);
  const [tag, setTag] = useState(tagline);
  const toast = useToast();
  useEffect(() => {
    if (state.ok) toast("Shop details saved");
  }, [state.savedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-5">
      <form action={action} className="card space-y-4 p-5">
        <div>
          <label className="label" htmlFor="shop_name">Shop name</label>
          <input id="shop_name" name="shop_name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="tagline">Tagline <span className="font-normal">(optional)</span></label>
          <input id="tagline" name="tagline" maxLength={120} value={tag} onChange={(e) => setTag(e.target.value)} className="input" placeholder="Lutong bahay, made fresh every day." />
        </div>
        {state.error && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{state.error}</p>}
        <button className="btn-primary" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
      </form>

      <div>
        <div className="label">Preview</div>
        <div className="banig overflow-hidden rounded-3xl px-5 py-6 text-white shadow-soft">
          <div className="font-display text-2xl font-extrabold">{name || "Shop name"}</div>
          {tag && <div className="mt-1 text-sm text-white/85">{tag}</div>}
        </div>
      </div>
    </div>
  );
}
