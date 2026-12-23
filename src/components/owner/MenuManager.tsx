"use client";

import { useActionState, useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ImagePlus, Pencil, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import { removeMenuItem, saveMenu, toggleAvailable, type MenuFormState } from "@/app/actions";
import { peso } from "@/lib/format";
import FoodImage from "@/components/ui/FoodImage";
import Sheet from "@/components/ui/Sheet";
import Switch from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";

type Addon = { id: number; name: string; price_cents: number; available: number };
type Item = {
  id: number;
  name: string;
  description: string;
  category: string;
  price_cents: number;
  available: number;
  image_version: number;
  addons: Addon[];
};

export default function MenuManager({ menu }: { menu: Item[] }) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [formKey, setFormKey] = useState(0);
  const categories = useMemo(() => [...new Set(menu.map((m) => m.category))], [menu]);

  const shown = menu.filter(
    (m) => (cat === "All" || m.category === cat) && `${m.name} ${m.description} ${m.category}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const soldOut = menu.filter((m) => !m.available).length;

  const open = (item: Item | "new") => {
    setFormKey((k) => k + 1);
    setEditing(item);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h1 className="text-3xl font-extrabold">Menu</h1>
          <p className="text-sm text-ink-soft">
            {menu.length} dishes{soldOut ? ` · ${soldOut} sold out` : ""}
          </p>
        </div>
        <button type="button" onClick={() => open("new")} className="btn-primary">
          <Plus className="size-4" /> Add dish
        </button>
      </div>

      {menu.length > 0 && (
        <div className="space-y-3">
          <label className="relative block max-w-md">
            <span className="sr-only">Search dishes</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink-soft" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search dishes" className="input pl-11" />
          </label>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {["All", ...categories].map((c) => (
              <button key={c} type="button" onClick={() => setCat(c)} className={`relative shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold ${cat === c ? "text-white" : "bg-white text-ink-soft"}`}>
                {cat === c && <motion.span layoutId="menu-cat" className="absolute inset-0 rounded-full bg-ink" />}
                <span className="relative">{c}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {menu.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 p-12 text-center">
          <div className="grid size-16 place-items-center rounded-full bg-clay-50 text-clay-600">
            <ImagePlus className="size-8" />
          </div>
          <h2 className="text-xl font-bold">Add your first dish</h2>
          <p className="max-w-sm text-sm text-ink-soft">Give it a name, a price and a photo. Customers see it as soon as you save.</p>
          <button type="button" onClick={() => open("new")} className="btn-primary mt-2">
            <Plus className="size-4" /> Add dish
          </button>
        </div>
      ) : (
        <motion.ul layout className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence initial={false}>
            {shown.map((m) => (
              <DishCard key={m.id} item={m} onEdit={() => open(m)} />
            ))}
          </AnimatePresence>
        </motion.ul>
      )}
      {menu.length > 0 && shown.length === 0 && <p className="text-center text-sm text-ink-soft">No dishes match.</p>}

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add a dish" : "Edit dish"}>
        {editing !== null && (
          <DishForm key={formKey} item={editing === "new" ? undefined : editing} categories={categories} onSaved={() => setEditing(null)} />
        )}
      </Sheet>
    </div>
  );
}

function DishCard({ item: m, onEdit }: { item: Item; onEdit: () => void }) {
  const [available, setAvailable] = useOptimistic(!!m.available);
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const toast = useToast();

  return (
    <motion.li
      layout
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94 }}
      className={`card group overflow-hidden ${pending ? "opacity-70" : ""}`}
      data-testid="dish-card"
    >
      <div className="relative aspect-[16/10] overflow-hidden">
        <FoodImage id={m.id} version={m.image_version} name={m.name} category={m.category} className={`size-full transition duration-500 group-hover:scale-105 ${available ? "" : "grayscale"}`} />
        <span className="chip absolute left-3 top-3 bg-white/95 text-ink shadow-soft">{m.category}</span>
        {!available && <span className="chip absolute right-3 top-3 bg-ink text-cream">Sold out</span>}
      </div>
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-sans font-bold leading-snug">{m.name}</h3>
            {m.description && <p className="line-clamp-2 text-sm text-ink-soft">{m.description}</p>}
          </div>
          <span className="font-display text-lg font-bold text-clay-700">{peso(m.price_cents)}</span>
        </div>
        {m.addons.length > 0 && (
          <div className="flex flex-wrap gap-1.5" aria-label="Add-ons">
            {m.addons.map((a) => (
              <span key={a.id} className={`chip bg-cream-2 text-ink-soft ${a.available ? "" : "line-through opacity-60"}`}>
                + {a.name} {peso(a.price_cents)}
              </span>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2 border-t border-line pt-3">
          <Switch
            checked={available}
            label={`${m.name} available`}
            onChange={(v) =>
              start(async () => {
                setAvailable(v);
                const fd = new FormData();
                fd.set("id", String(m.id));
                fd.set("available", v ? "1" : "0");
                await toggleAvailable(fd);
                toast(v ? `${m.name} is back on the menu` : `${m.name} marked sold out`);
              })
            }
          />
          <span className="text-sm font-medium text-ink-soft">{available ? "Available" : "Sold out"}</span>
          <div className="ml-auto flex items-center gap-1">
            {confirm ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    start(async () => {
                      const fd = new FormData();
                      fd.set("id", String(m.id));
                      await removeMenuItem(fd);
                      toast(`${m.name} deleted`);
                    })
                  }
                  className="btn bg-red-600 px-3 py-1.5 text-white hover:bg-red-700"
                >
                  Delete
                </button>
                <button type="button" aria-label="Keep dish" onClick={() => setConfirm(false)} className="grid size-9 place-items-center rounded-full hover:bg-cream-2">
                  <X className="size-4" />
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={onEdit} aria-label={`Edit ${m.name}`} className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-cream-2 hover:text-ink">
                  <Pencil className="size-4" />
                </button>
                <button type="button" onClick={() => setConfirm(true)} aria-label={`Delete ${m.name}`} className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-red-50 hover:text-red-600">
                  <Trash2 className="size-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </motion.li>
  );
}

/** Shrinks a photo in the browser so uploads stay small and fast on mobile data. */
async function resizeImage(file: File, max = 900): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

function DishForm({ item, categories, onSaved }: { item?: Item; categories: string[]; onSaved: () => void }) {
  const [state, action, pending] = useActionState<MenuFormState, FormData>(saveMenu, {});
  const [available, setAvailable] = useState(item ? !!item.available : true);
  const [category, setCategory] = useState(item?.category ?? "");
  const [photo, setPhoto] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [addons, setAddons] = useState<AddonRow[]>(() =>
    (item?.addons ?? []).map((a) => ({ key: `a${a.id}`, id: a.id, name: a.name, price: (a.price_cents / 100).toFixed(2), available: !!a.available })),
  );
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  useEffect(() => {
    if (state.ok) {
      toast(item ? "Changes saved" : "Dish added to the menu");
      onSaved();
    }
  }, [state.savedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasPhoto = photo || (!removePhoto && item && item.image_version > 0);

  return (
    <form action={action} className="space-y-4 pt-1">
      {item && <input type="hidden" name="id" value={item.id} />}
      <input type="hidden" name="image_data" value={photo ?? ""} />
      <input type="hidden" name="remove_image" value={removePhoto && !photo ? "1" : ""} />
      <input type="hidden" name="available" value={available ? "on" : ""} />
      <input type="hidden" name="addons" value={JSON.stringify(addons.map(({ id, name, price, available }) => ({ id, name, price, available })))} />

      <div>
        <span className="label">Photo</span>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="group relative block aspect-[16/10] w-full overflow-hidden rounded-3xl border-2 border-dashed border-line bg-white transition hover:border-clay-500/50"
        >
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="New photo" className="size-full object-cover" />
          ) : hasPhoto && item ? (
            <FoodImage id={item.id} version={item.image_version} name={item.name} category={item.category} className="size-full" />
          ) : (
            <span className="flex size-full flex-col items-center justify-center gap-2 text-sm font-semibold text-ink-soft">
              <ImagePlus className="size-8 text-clay-500 transition group-hover:scale-110" />
              {busy ? "Preparing photo…" : "Tap to add a photo"}
            </span>
          )}
          {hasPhoto && <span className="chip absolute bottom-3 right-3 bg-white/95 text-ink shadow-soft">Change photo</span>}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setBusy(true);
            try {
              setPhoto(await resizeImage(f));
              setRemovePhoto(false);
            } catch {
              toast("That photo could not be opened", "error");
            } finally {
              setBusy(false);
              e.target.value = "";
            }
          }}
        />
        {hasPhoto && (
          <button
            type="button"
            onClick={() => {
              setPhoto(null);
              setRemovePhoto(true);
            }}
            className="mt-2 text-xs font-semibold text-ink-soft underline-offset-4 hover:text-red-600 hover:underline"
          >
            Remove photo
          </button>
        )}
      </div>

      <div>
        <label className="label" htmlFor="name">Dish name</label>
        <input id="name" name="name" required maxLength={80} defaultValue={item?.name} className="input" placeholder="e.g. Pork Adobo" />
      </div>
      <div>
        <label className="label" htmlFor="price">Price</label>
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-ink-soft">₱</span>
          <input id="price" name="price" required inputMode="decimal" defaultValue={item ? (item.price_cents / 100).toFixed(2) : ""} className="input pl-9" placeholder="120.00" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="category">Category</label>
        <input id="category" name="category" maxLength={40} value={category} onChange={(e) => setCategory(e.target.value)} className="input" placeholder="e.g. Rice meals, Drinks" />
        {categories.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <button key={c} type="button" onClick={() => setCategory(c)} className={`chip transition ${category === c ? "bg-ink text-cream" : "bg-white text-ink-soft hover:text-ink"}`}>
                {c}
              </button>
            ))}
          </div>
        )}
      </div>
      <div>
        <label className="label" htmlFor="description">Description <span className="font-normal">(optional)</span></label>
        <textarea id="description" name="description" maxLength={300} rows={2} defaultValue={item?.description} className="input resize-none" placeholder="What makes it special?" />
      </div>
      <AddonsEditor rows={addons} onChange={setAddons} />
      <div className="flex items-center justify-between rounded-2xl bg-white p-3.5 shadow-soft">
        <div>
          <div className="text-sm font-semibold">Available to order</div>
          <div className="text-xs text-ink-soft">Turn off when it runs out today</div>
        </div>
        <Switch checked={available} onChange={setAvailable} label="Available to order" />
      </div>

      <AnimatePresence>
        {state.error && (
          <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {state.error}
          </motion.p>
        )}
      </AnimatePresence>
      <button className="btn-primary w-full py-3.5" disabled={pending || busy}>
        {pending && <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
        {pending ? "Saving…" : item ? "Save changes" : "Add to menu"}
      </button>
    </form>
  );
}

type AddonRow = { key: string; id?: number; name: string; price: string; available: boolean };

let rowSeq = 0;

/** Extras a customer can add to this dish, like extra rice or an egg. Each one adds its price to the dish. */
function AddonsEditor({ rows, onChange }: { rows: AddonRow[]; onChange: (rows: AddonRow[]) => void }) {
  const update = (key: string, patch: Partial<AddonRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const add = (name = "", price = "") => onChange([...rows, { key: `n${++rowSeq}`, name, price, available: true }]);
  const ideas = [
    ["Extra rice", "20"],
    ["Egg", "15"],
    ["Extra sauce", "10"],
  ].filter(([n]) => !rows.some((r) => r.name.toLowerCase() === n.toLowerCase()));

  return (
    <fieldset className="rounded-3xl border border-line bg-white/60 p-4">
      <legend className="flex items-center gap-1.5 px-1 text-[13px] font-semibold text-ink-soft">
        <Sparkles className="size-4 text-clay-500" /> Add-ons <span className="font-normal">(optional)</span>
      </legend>
      <p className="mb-3 text-xs text-ink-soft">Customers can tick these when they order this dish. The price is added to the dish.</p>
      <ul className="space-y-2">
        <AnimatePresence initial={false}>
          {rows.map((r) => (
            <motion.li key={r.key} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <div className="flex items-center gap-2" data-testid="addon-row">
                <input
                  aria-label="Add-on name"
                  value={r.name}
                  maxLength={60}
                  onChange={(e) => update(r.key, { name: e.target.value })}
                  placeholder="e.g. Extra rice"
                  className={`input min-w-0 flex-1 py-2.5 ${r.available ? "" : "text-ink-soft line-through"}`}
                />
                <div className="relative w-24 shrink-0">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-soft">₱</span>
                  <input aria-label={`${r.name || "Add-on"} price`} value={r.price} inputMode="decimal" onChange={(e) => update(r.key, { price: e.target.value })} placeholder="0" className="input py-2.5 pl-7" />
                </div>
                <Switch checked={r.available} onChange={(v) => update(r.key, { available: v })} label={`${r.name || "Add-on"} available`} />
                <button type="button" aria-label={`Remove ${r.name || "add-on"}`} onClick={() => onChange(rows.filter((x) => x.key !== r.key))} className="grid size-9 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-red-50 hover:text-red-600">
                  <X className="size-4" />
                </button>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => add()} className="btn-ghost px-3 py-1.5 text-xs">
          <Plus className="size-3.5" /> Add an add-on
        </button>
        {ideas.map(([n, p]) => (
          <button key={n} type="button" onClick={() => add(n, p)} className="chip bg-cream-2 text-ink-soft hover:text-ink">
            + {n}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
