"use client";

import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Banknote, Check, Flame, Minus, Plus, Receipt, Search, ShoppingBag, Sparkles, Store, Trash2, UtensilsCrossed, X } from "lucide-react";
import { customerSignOut, placeOrder, type PlaceOrderState } from "@/app/actions";
import { DiscordButton, DiscordMark } from "@/components/ui/Discord";
import { peso } from "@/lib/format";
import FoodImage from "@/components/ui/FoodImage";
import Sheet from "@/components/ui/Sheet";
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
type Settings = { shop_name: string; tagline: string; accepting_orders: boolean };
type Customer = { name: string; username: string; avatar: string | null } | null;
/** One line of the cart: a dish with one set of add-ons. The same dish with other add-ons is another line. */
type CartLine = { key: string; id: number; qty: number; addons: number[] };
type Line = { key: string; item: Item; qty: number; addons: Addon[]; unit: number };

const CART_KEY = "afh-cart-v2";
const OLD_CART_KEY = "afh-cart";
const DETAILS_KEY = "afh-details";
const slug = (s: string) => "cat-" + s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const keyOf = (id: number, addons: number[]) => `${id}:${[...addons].sort((a, b) => a - b).join(",")}`;
const availableAddons = (m: Item) => m.addons.filter((a) => a.available);

export default function OrderApp({
  menu,
  popular,
  settings,
  customer,
  discord,
  signin,
}: {
  menu: Item[];
  popular: number[];
  settings: Settings;
  customer: Customer;
  discord: boolean;
  signin: string | null;
}) {
  const toast = useToast();

  // Say how a Discord sign-in went, once, then tidy the address bar.
  useEffect(() => {
    if (!signin) return;
    const msg: Record<string, [string, "ok" | "error"]> = {
      ok: [customer ? `Signed in as ${customer.name}` : "Signed in", "ok"],
      cancelled: ["Discord sign-in was cancelled", "error"],
      failed: ["Discord sign-in didn't work. You can order as a guest.", "error"],
      unavailable: ["Discord sign-in isn't set up yet. You can order as a guest.", "error"],
    };
    const m = msg[signin];
    if (m) toast(m[0], m[1]);
    const u = new URL(window.location.href);
    u.searchParams.delete("signin");
    window.history.replaceState(null, "", u.pathname + u.search + u.hash);
  }, [signin]); // eslint-disable-line react-hooks/exhaustive-deps

  const [cart, setCart] = useState<CartLine[]>([]);
  const [picking, setPicking] = useState<Item | null>(null);
  const [query, setQuery] = useState("");
  const [sheet, setSheet] = useState(false);
  const [active, setActive] = useState<string>("");
  const navRef = useRef<HTMLDivElement>(null);

  const byId = useMemo(() => new Map(menu.map((m) => [m.id, m])), [menu]);

  // Restore the cart from this phone, dropping anything no longer on sale.
  useEffect(() => {
    try {
      let saved = JSON.parse(localStorage.getItem(CART_KEY) || "null") as CartLine[] | null;
      if (!saved) {
        // carts saved before add-ons existed: { dishId: qty }
        const old = JSON.parse(localStorage.getItem(OLD_CART_KEY) || "{}") as Record<string, number>;
        saved = Object.entries(old).map(([id, qty]) => ({ key: keyOf(Number(id), []), id: Number(id), qty, addons: [] }));
        localStorage.removeItem(OLD_CART_KEY);
      }
      const clean = (Array.isArray(saved) ? saved : []).filter((l) => {
        const item = byId.get(l.id);
        return item?.available && l.qty > 0 && l.addons.every((a) => item.addons.some((x) => x.id === a && x.available));
      });
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCart(clean.map((l) => ({ ...l, qty: Math.min(50, l.qty), key: keyOf(l.id, l.addons) })));
    } catch {}
  }, [byId]);
  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }, [cart]);

  const categories = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, Item[]>();
    for (const m of menu) {
      if (q && !`${m.name} ${m.description} ${m.category}`.toLowerCase().includes(q)) continue;
      map.set(m.category, [...(map.get(m.category) ?? []), m]);
    }
    // Sold-out dishes go to the end of their category.
    for (const list of map.values()) list.sort((a, b) => b.available - a.available);
    return [...map.entries()];
  }, [menu, query]);

  // Highlight the category you're scrolling through.
  useEffect(() => {
    const els = categories.map(([c]) => document.getElementById(slug(c))).filter(Boolean) as HTMLElement[];
    if (els.length === 0) return;
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: "-140px 0px -55% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [categories]);

  useEffect(() => {
    const pill = navRef.current?.querySelector<HTMLElement>(`[data-cat="${active}"]`);
    pill?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [active]);

  /** Add `d` of a dish with these add-ons (or take away when d is negative). */
  const addTo = useCallback(
    (id: number, addons: number[], d: number) => {
      const key = keyOf(id, addons);
      const isNew = d > 0 && !cart.some((l) => l.key === key);
      setCart((c) => {
        const cur = c.find((l) => l.key === key);
        const qty = Math.max(0, Math.min(50, (cur?.qty ?? 0) + d));
        if (!cur) return qty ? [...c, { key, id, qty, addons: [...addons].sort((a, b) => a - b) }] : c;
        return qty ? c.map((l) => (l.key === key ? { ...l, qty } : l)) : c.filter((l) => l.key !== key);
      });
      if (isNew) toast(`${byId.get(id)?.name ?? "Item"} added`);
    },
    [byId, cart, toast],
  );
  const change = useCallback((key: string, d: number) => {
    const l = cart.find((x) => x.key === key);
    if (l) addTo(l.id, l.addons, d);
  }, [cart, addTo]);
  const tapAdd = (m: Item) => (availableAddons(m).length ? setPicking(m) : addTo(m.id, [], 1));

  const lines: Line[] = cart
    .map((l) => {
      const item = byId.get(l.id);
      if (!item) return null;
      const addons = l.addons.map((a) => item.addons.find((x) => x.id === a)).filter(Boolean) as Addon[];
      return { key: l.key, item, qty: l.qty, addons, unit: item.price_cents + addons.reduce((s, a) => s + a.price_cents, 0) };
    })
    .filter(Boolean) as Line[];
  const total = lines.reduce((s, l) => s + l.qty * l.unit, 0);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const qtyOf = (id: number) => cart.filter((l) => l.id === id).reduce((s, l) => s + l.qty, 0);
  const open = settings.accepting_orders;

  return (
    <div className="flex-1 pb-32">
      {/* Header */}
      <header className="banig relative overflow-hidden px-5 pt-10 pb-16 text-white">
        <div className="pointer-events-none absolute -right-10 -top-14 size-56 rounded-full bg-turmeric/30 blur-3xl" />
        <div className="relative mx-auto max-w-3xl">
          <AccountBar customer={customer} discord={discord} />
          <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="text-3xl font-extrabold sm:text-4xl">
            {settings.shop_name}
          </motion.h1>
          {settings.tagline && (
            <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }} className="mt-1 text-white/85">
              {settings.tagline}
            </motion.p>
          )}
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className="mt-4 flex flex-wrap gap-2">
            <span className={`chip ${open ? "bg-white text-leaf" : "bg-white/90 text-red-700"}`}>
              <span className={`size-2 rounded-full ${open ? "bg-leaf animate-pulse" : "bg-red-600"}`} />
              {open ? "Taking orders" : "Not taking online orders"}
            </span>
            <span className="chip bg-white/15 text-white">
              <Banknote className="size-3.5" /> Cash only
            </span>
            <span className="chip bg-white/15 text-white">
              <UtensilsCrossed className="size-3.5" /> Dine in or pick up
            </span>
          </motion.div>
        </div>
      </header>

      {/* Search + categories */}
      <div className="sticky top-0 z-30 -mt-8 px-4">
        <div className="mx-auto max-w-3xl rounded-3xl border border-line bg-cream/90 p-2 shadow-soft backdrop-blur-md">
          <label className="relative block">
            <span className="sr-only">Search the menu</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink-soft" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search adobo, sinigang, drinks…"
              className="input rounded-2xl border-transparent bg-white pl-11"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-ink-soft hover:bg-cream-2">
                <X className="size-4" />
              </button>
            )}
          </label>
          {categories.length > 1 && (
            <nav ref={navRef} aria-label="Menu categories" className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto">
              {categories.map(([c]) => {
                const id = slug(c);
                const isActive = active === id;
                return (
                  <a
                    key={c}
                    href={`#${id}`}
                    data-cat={id}
                    onClick={(e) => {
                      e.preventDefault();
                      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
                      setActive(id);
                    }}
                    className={`relative shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${isActive ? "text-white" : "text-ink-soft hover:text-ink"}`}
                  >
                    {isActive && <motion.span layoutId="cat-pill" className="absolute inset-0 rounded-full bg-ink" />}
                    <span className="relative">{c}</span>
                  </a>
                );
              })}
            </nav>
          )}
        </div>
      </div>

      <main className="mx-auto max-w-3xl px-4">
        {!open && (
          <div className="card mt-5 flex items-start gap-3 border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <Store className="mt-0.5 size-5 shrink-0" />
            <p>We&apos;re not taking online orders right now. You can still look at the menu and order at the counter.</p>
          </div>
        )}

        {menu.length === 0 && <EmptyState title="The menu is being prepared" text="Please check back in a little while." />}
        {menu.length > 0 && categories.length === 0 && <EmptyState title="No dishes match" text={`Nothing on the menu matches “${query}”.`} />}

        {categories.map(([cat, items]) => (
          <section key={cat} id={slug(cat)} className="scroll-mt-36 pt-7">
            <h2 className="mb-3 text-xl font-bold">{cat}</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {items.map((m, i) => (
                <MenuCard
                  key={m.id}
                  item={m}
                  index={i}
                  qty={qtyOf(m.id)}
                  plainQty={cart.find((l) => l.key === keyOf(m.id, []))?.qty ?? 0}
                  popular={popular.includes(m.id)}
                  canOrder={open}
                  onAdd={() => tapAdd(m)}
                  onRemove={() => addTo(m.id, [], -1)}
                />
              ))}
            </ul>
          </section>
        ))}
      </main>

      {/* Cart bar */}
      <AnimatePresence>
        {count > 0 && (
          <motion.div
            initial={{ y: 120, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 120, opacity: 0 }}
            className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
          >
            <button
              type="button"
              onClick={() => setSheet(true)}
              className="mx-auto flex w-full max-w-3xl items-center gap-3 rounded-full bg-ink p-2 pr-6 text-left text-cream shadow-lift transition active:scale-[0.98]"
            >
              <span className="relative grid size-12 place-items-center rounded-full bg-clay-500">
                <ShoppingBag className="size-5" />
                <motion.span
                  key={count}
                  initial={{ scale: 0.4 }}
                  animate={{ scale: 1 }}
                  className="absolute -right-1 -top-1 grid min-w-6 place-items-center rounded-full bg-turmeric px-1.5 text-xs font-bold text-ink"
                >
                  {count}
                </motion.span>
              </span>
              <span className="flex-1">
                <span className="block text-sm font-semibold">View order</span>
                <span className="block text-xs text-cream/70">Pay cash when served</span>
              </span>
              <motion.span key={total} initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="font-display text-lg font-bold">
                {peso(total)}
              </motion.span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <CheckoutSheet open={sheet} onClose={() => setSheet(false)} lines={lines} total={total} onChange={change} canOrder={open} customer={customer} discord={discord} />
      <AddonSheet
        item={picking}
        onClose={() => setPicking(null)}
        onAdd={(addons, qty) => {
          if (picking) addTo(picking.id, addons, qty);
          setPicking(null);
        }}
      />
    </div>
  );
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="card mt-6 flex flex-col items-center gap-2 p-10 text-center">
      <div className="grid size-14 place-items-center rounded-full bg-clay-50 text-clay-600">
        <UtensilsCrossed className="size-7" />
      </div>
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="text-sm text-ink-soft">{text}</p>
    </div>
  );
}

function MenuCard({
  item: m,
  index,
  qty,
  plainQty,
  popular,
  canOrder,
  onAdd,
  onRemove,
}: {
  item: Item;
  index: number;
  qty: number;
  plainQty: number;
  popular: boolean;
  canOrder: boolean;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const hasAddons = availableAddons(m).length > 0;
  const soldOut = !m.available;
  return (
    <motion.li
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ delay: Math.min(index, 6) * 0.04 }}
      className={`card flex gap-3 overflow-hidden p-3 transition-shadow hover:shadow-lift ${qty ? "ring-2 ring-clay-500/60" : ""} ${soldOut ? "opacity-60" : ""}`}
      data-testid="menu-item"
    >
      <div className="relative size-24 shrink-0 overflow-hidden rounded-2xl sm:size-28">
        <FoodImage id={m.id} version={m.image_version} name={m.name} category={m.category} className={`size-full ${soldOut ? "grayscale" : ""}`} />
        {popular && !soldOut && (
          <span className="chip absolute left-1.5 top-1.5 bg-white/95 px-2 py-0.5 text-[11px] text-clay-600 shadow-soft">
            <Flame className="size-3" /> Popular
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="font-sans text-[15px] font-bold leading-snug">{m.name}</h3>
        {m.description && <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-ink-soft">{m.description}</p>}
        {hasAddons && !soldOut && (
          <p className="mt-1 flex items-center gap-1 text-[12px] font-semibold text-clay-600">
            <Sparkles className="size-3.5" /> Add-ons available
          </p>
        )}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <span className="font-display text-lg font-bold text-clay-700">{peso(m.price_cents)}</span>
          {soldOut ? (
            <span className="chip bg-cream-2 text-ink-soft">Sold out</span>
          ) : canOrder ? (
            <div className="flex h-10 items-center">
              <AnimatePresence initial={false} mode="popLayout">
                {hasAddons && qty > 0 && (
                  <motion.span key="count" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} className="chip mr-2 bg-clay-50 text-clay-700">
                    {qty} in order
                  </motion.span>
                )}
                {!hasAddons && plainQty > 0 && (
                  <motion.div
                    key="stepper"
                    initial={{ opacity: 0, x: 16, scale: 0.9 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: 16, scale: 0.9 }}
                    className="mr-1 flex items-center"
                  >
                    <button
                      type="button"
                      aria-label={`Remove one ${m.name}`}
                      onClick={onRemove}
                      className="grid size-10 place-items-center rounded-full bg-cream-2 text-ink transition active:scale-90"
                    >
                      {plainQty === 1 ? <Trash2 className="size-4" /> : <Minus className="size-4" />}
                    </button>
                    <motion.span key={plainQty} initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="w-8 text-center font-bold tabular-nums">
                      {plainQty}
                    </motion.span>
                  </motion.div>
                )}
              </AnimatePresence>
              <motion.button
                layout
                type="button"
                whileTap={{ scale: 0.85 }}
                aria-label={`Add ${m.name}`}
                onClick={onAdd}
                className="grid size-10 place-items-center rounded-full bg-clay-500 text-white shadow-[0_6px_14px_-6px_rgb(226_84_28/0.8)] hover:bg-clay-600"
              >
                <Plus className="size-5" />
              </motion.button>
            </div>
          ) : null}
        </div>
      </div>
    </motion.li>
  );
}

function CheckoutSheet({
  open,
  onClose,
  lines,
  total,
  onChange,
  canOrder,
  customer,
  discord,
}: {
  open: boolean;
  onClose: () => void;
  lines: Line[];
  total: number;
  onChange: (key: string, d: number) => void;
  canOrder: boolean;
  customer: Customer;
  discord: boolean;
}) {
  const [state, action, pending] = useActionState<PlaceOrderState, FormData>(placeOrder, {});
  const [orderType, setOrderType] = useState<"dine-in" | "pickup">("dine-in");
  const [details, setDetails] = useState({ customer_name: "", phone: "" });

  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem(DETAILS_KEY) || "{}");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDetails({ customer_name: d.customer_name || customer?.name || "", phone: d.phone ?? "" });
    } catch {}
  }, [customer?.name]);

  useEffect(() => {
    if (lines.length === 0 && open) onClose();
  }, [lines.length, open, onClose]);

  const formId = "checkout-form";
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Your order"
      footer={
        <div className="space-y-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-ink-soft">Total, pay in cash</span>
            <span className="font-display text-2xl font-bold">{peso(total)}</span>
          </div>
          <button form={formId} type="submit" disabled={pending || !canOrder || lines.length === 0} className="btn-primary w-full py-3.5 text-base">
            {pending ? <span className="size-5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : null}
            {pending ? "Sending your order…" : "Place order"}
          </button>
        </div>
      }
    >
      <ul className="space-y-2">
        <AnimatePresence initial={false}>
          {lines.map(({ key, item, qty, addons, unit }) => (
            <motion.li
              key={key}
              layout
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
              data-testid="cart-line"
            >
              <div className="flex items-center gap-3 rounded-2xl bg-white p-2.5 shadow-soft">
                <FoodImage id={item.id} version={item.image_version} name={item.name} category={item.category} className="size-12 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{item.name}</div>
                  {addons.length > 0 && <div className="truncate text-xs font-medium text-clay-700">+ {addons.map((a) => a.name).join(", ")}</div>}
                  <div className="text-xs text-ink-soft">{peso(unit)} each</div>
                </div>
                <div className="flex items-center rounded-full bg-cream-2">
                  <button type="button" aria-label={`Remove one ${item.name}`} onClick={() => onChange(key, -1)} className="grid size-8 place-items-center rounded-full active:scale-90">
                    <Minus className="size-3.5" />
                  </button>
                  <span className="w-6 text-center text-sm font-bold tabular-nums">{qty}</span>
                  <button type="button" aria-label={`Add one ${item.name}`} onClick={() => onChange(key, 1)} className="grid size-8 place-items-center rounded-full active:scale-90">
                    <Plus className="size-3.5" />
                  </button>
                </div>
                <div className="w-20 text-right text-sm font-bold tabular-nums">{peso(qty * unit)}</div>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      <form
        id={formId}
        action={action}
        onSubmit={() => localStorage.setItem(DETAILS_KEY, JSON.stringify(details))}
        className="mt-5 space-y-4"
      >
        {customer ? (
          <div className="flex items-center gap-3 rounded-2xl bg-[#eef0ff] px-4 py-3 text-sm" data-testid="signed-in-note">
            <DiscordMark className="size-5 text-[#5865F2]" />
            <span className="flex-1">
              Ordering as <b>{customer.name}</b>. This order is saved to your account.
            </span>
          </div>
        ) : (
          discord && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm shadow-soft" data-testid="guest-note">
              <span className="flex-1 text-ink-soft">Ordering as a guest. Sign in to keep your past orders.</span>
              <DiscordButton next="/order" small />
            </div>
          )
        )}
        <input type="hidden" name="cart" value={JSON.stringify(lines.map((l) => ({ id: l.item.id, qty: l.qty, addons: l.addons.map((a) => a.id) })))} />
        <div>
          <label className="label" htmlFor="customer_name">Your name</label>
          <input
            id="customer_name"
            name="customer_name"
            required
            maxLength={80}
            autoComplete="name"
            value={details.customer_name}
            onChange={(e) => setDetails((d) => ({ ...d, customer_name: e.target.value }))}
            className="input"
            placeholder="So we can call you when it's ready"
          />
        </div>
        <div>
          <label className="label" htmlFor="phone">Mobile number <span className="font-normal">(optional)</span></label>
          <input
            id="phone"
            name="phone"
            maxLength={30}
            inputMode="tel"
            autoComplete="tel"
            value={details.phone}
            onChange={(e) => setDetails((d) => ({ ...d, phone: e.target.value }))}
            className="input"
            placeholder="09XX XXX XXXX"
          />
        </div>
        <fieldset>
          <legend className="label">How will you eat?</legend>
          <div className="relative grid grid-cols-2 rounded-full bg-cream-2 p-1">
            {(["dine-in", "pickup"] as const).map((t) => (
              <label key={t} className="relative cursor-pointer rounded-full py-2.5 text-center text-sm font-semibold">
                <input type="radio" name="order_type" value={t} checked={orderType === t} onChange={() => setOrderType(t)} className="peer sr-only" />
                {orderType === t && <motion.span layoutId="order-type" className="absolute inset-0 rounded-full bg-white shadow-soft" />}
                <span className={`relative ${orderType === t ? "text-ink" : "text-ink-soft"}`}>{t === "dine-in" ? "Dine in" : "Pick up"}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <AnimatePresence initial={false}>
          {orderType === "dine-in" && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <label className="label" htmlFor="table_no">Table number <span className="font-normal">(optional)</span></label>
              <input id="table_no" name="table_no" maxLength={20} inputMode="numeric" className="input" placeholder="e.g. 4" />
            </motion.div>
          )}
        </AnimatePresence>
        <div>
          <label className="label" htmlFor="note">Note for the kitchen <span className="font-normal">(optional)</span></label>
          <textarea id="note" name="note" maxLength={300} rows={2} className="input resize-none" placeholder="Less spicy, no onions, extra rice…" />
        </div>
        <AnimatePresence>
          {state.error && (
            <motion.p
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: [0, -6, 6, -3, 0] }}
              exit={{ opacity: 0 }}
              role="alert"
              className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
            >
              {state.error}
            </motion.p>
          )}
        </AnimatePresence>
      </form>
    </Sheet>
  );
}

/** Pick add-ons and how many, then add to the order. */
function AddonSheet({ item, onClose, onAdd }: { item: Item | null; onClose: () => void; onAdd: (addons: number[], qty: number) => void }) {
  return (
    <Sheet open={item !== null} onClose={onClose} title={item?.name ?? ""}>
      {item && <AddonPicker key={item.id} item={item} onAdd={onAdd} />}
    </Sheet>
  );
}

function AddonPicker({ item, onAdd }: { item: Item; onAdd: (addons: number[], qty: number) => void }) {
  const [chosen, setChosen] = useState<number[]>([]);
  const [qty, setQty] = useState(1);
  const unit = item.price_cents + item.addons.filter((a) => chosen.includes(a.id)).reduce((s, a) => s + a.price_cents, 0);
  return (
    <div className="space-y-4 pt-1">
      <div className="flex gap-3">
        <FoodImage id={item.id} version={item.image_version} name={item.name} category={item.category} className="size-20 shrink-0 rounded-2xl" />
        <div>
          {item.description && <p className="text-sm text-ink-soft">{item.description}</p>}
          <p className="mt-1 font-display text-lg font-bold text-clay-700">{peso(item.price_cents)}</p>
        </div>
      </div>
      <fieldset>
        <legend className="label">Add-ons <span className="font-normal">(pick any)</span></legend>
        <ul className="space-y-2">
          {item.addons.map((a) => {
            const on = chosen.includes(a.id);
            const off = !a.available;
            return (
              <li key={a.id}>
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-2xl border bg-white p-3.5 transition ${on ? "border-clay-500 ring-2 ring-clay-500/20" : "border-line"} ${off ? "cursor-not-allowed opacity-50" : "active:scale-[0.99]"}`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={on}
                    disabled={off}
                    onChange={() => setChosen((c) => (on ? c.filter((x) => x !== a.id) : [...c, a.id]))}
                  />
                  <motion.span
                    animate={{ scale: on ? [1, 1.2, 1] : 1 }}
                    className={`grid size-6 place-items-center rounded-lg border-2 ${on ? "border-clay-500 bg-clay-500 text-white" : "border-line bg-white"}`}
                  >
                    {on && <Check className="size-4" strokeWidth={3} />}
                  </motion.span>
                  <span className="flex-1 text-sm font-semibold">{a.name}</span>
                  <span className="text-sm text-ink-soft">{off ? "Sold out" : `+ ${peso(a.price_cents)}`}</span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>
      <div className="flex items-center justify-between">
        <span className="label mb-0">How many?</span>
        <div className="flex items-center rounded-full bg-cream-2 p-1">
          <button type="button" aria-label="One less" onClick={() => setQty((q) => Math.max(1, q - 1))} className="grid size-9 place-items-center rounded-full bg-white shadow-soft active:scale-90">
            <Minus className="size-4" />
          </button>
          <motion.span key={qty} initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="w-10 text-center font-bold tabular-nums">
            {qty}
          </motion.span>
          <button type="button" aria-label="One more" onClick={() => setQty((q) => Math.min(50, q + 1))} className="grid size-9 place-items-center rounded-full bg-white shadow-soft active:scale-90">
            <Plus className="size-4" />
          </button>
        </div>
      </div>
      <button type="button" onClick={() => onAdd(chosen, qty)} className="btn-primary w-full py-3.5 text-base">
        Add to order ·{" "}
        <motion.span key={unit * qty} initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
          {peso(unit * qty)}
        </motion.span>
      </button>
    </div>
  );
}

function AccountBar({ customer, discord }: { customer: Customer; discord: boolean }) {
  if (customer) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-5 flex items-center justify-end gap-2" data-testid="account-bar">
        <Link href="/order/mine" className="chip bg-white/15 py-1.5 text-white hover:bg-white/25">
          <Receipt className="size-3.5" /> My orders
        </Link>
        <span className="chip bg-white py-1 pl-1 text-ink">
          {customer.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={customer.avatar} alt="" className="size-6 rounded-full" />
          ) : (
            <span className="grid size-6 place-items-center rounded-full bg-[#5865F2] text-white">
              <DiscordMark className="size-3.5" />
            </span>
          )}
          <span className="max-w-28 truncate">{customer.name}</span>
        </span>
        <form action={customerSignOut}>
          <button className="chip bg-white/15 py-1.5 text-white hover:bg-white/25">Sign out</button>
        </form>
      </motion.div>
    );
  }
  if (!discord) return null;
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-5 flex justify-end" data-testid="account-bar">
      <DiscordButton next="/order" />
    </motion.div>
  );
}
