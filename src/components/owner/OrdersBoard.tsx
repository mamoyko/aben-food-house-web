"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Banknote, Bell, BellOff, ChefHat, ClipboardList, Clock, PartyPopper, Phone, RotateCcw, StickyNote, X } from "lucide-react";
import { sendInvoice, updateOrderStatus } from "@/app/actions";
import AutoRefresh from "@/components/AutoRefresh";
import { localTime, peso, STATUS_LABEL, type OrderStatus } from "@/lib/format";
import { useToast } from "@/components/ui/Toast";
import { DiscordMark } from "@/components/ui/Discord";

type Order = {
  id: number;
  customer_name: string;
  phone: string;
  order_type: string;
  table_no: string;
  note: string;
  status: OrderStatus;
  total_cents: number;
  created_at: string;
  discord_username?: string | null;
  invoice_sent_at?: string | null;
  items: { name: string; price_cents: number; qty: number; addons: { name: string; price_cents: number }[]; addons_cents: number }[];
};

const COLUMNS: { status: OrderStatus; title: string; icon: typeof Bell; tone: string }[] = [
  { status: "new", title: "New", icon: ClipboardList, tone: "bg-clay-500" },
  { status: "preparing", title: "Cooking", icon: ChefHat, tone: "bg-turmeric" },
  { status: "ready", title: "Ready", icon: PartyPopper, tone: "bg-leaf" },
];

const NEXT: Partial<Record<OrderStatus, { status: OrderStatus; label: string; done: string }>> = {
  new: { status: "preparing", label: "Start cooking", done: "Cooking" },
  preparing: { status: "ready", label: "Mark ready", done: "Marked ready" },
  ready: { status: "completed", label: "Cash received", done: "Paid" },
};

function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function ago(iso: string, now: number) {
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.floor(mins / 60);
  return `${h} h ${mins % 60} min ago`;
}

// A short two-note chime made in the browser, no sound file needed.
function chime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [880, 1318.5].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.type = "sine";
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.55);
    });
  } catch {}
}

export default function OrdersBoard({
  view,
  orders,
  summary,
  botReady = false,
}: {
  view: "open" | "done";
  orders: Order[];
  summary: { cash_cents: number; paid: number; open: number };
  botReady?: boolean;
}) {
  const now = useNow();
  const [sound, setSound] = useState(false);
  const [mobileCol, setMobileCol] = useState<OrderStatus>("new");
  const seen = useRef<Set<number> | null>(null);
  const [fresh, setFresh] = useState<Set<number>>(new Set());

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSound(localStorage.getItem("afh-sound") === "1");
  }, []);

  // Spot orders that arrived since the last refresh: chime and highlight them.
  useEffect(() => {
    const ids = new Set(orders.filter((o) => o.status === "new").map((o) => o.id));
    if (seen.current) {
      const arrived = [...ids].filter((id) => !seen.current!.has(id));
      if (arrived.length) {
        if (sound) chime();
        setFresh(new Set(arrived));
        setTimeout(() => setFresh(new Set()), 6000);
      }
    }
    seen.current = ids;
  }, [orders, sound]);

  const newCount = orders.filter((o) => o.status === "new").length;
  useEffect(() => {
    document.title = newCount ? `(${newCount}) New orders` : "Orders";
  }, [newCount]);

  const grouped = useMemo(() => {
    const g: Record<string, Order[]> = { new: [], preparing: [], ready: [] };
    for (const o of orders) g[o.status]?.push(o);
    return g;
  }, [orders]);

  return (
    <div className="space-y-5">
      <AutoRefresh seconds={view === "open" ? 8 : 30} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h1 className="text-3xl font-extrabold">Orders</h1>
          <p className="text-sm text-ink-soft">New orders show up here by themselves.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            const v = !sound;
            setSound(v);
            localStorage.setItem("afh-sound", v ? "1" : "0");
            if (v) chime();
          }}
          className={`btn-ghost ${sound ? "border-clay-500/40 text-clay-600" : ""}`}
          aria-pressed={sound}
        >
          {sound ? <Bell className="size-4" /> : <BellOff className="size-4" />}
          {sound ? "Sound on" : "Sound off"}
        </button>
        <div className="flex rounded-full bg-cream-2 p-1 text-sm font-semibold">
          {(["open", "done"] as const).map((v) => (
            <Link key={v} href={v === "open" ? "/owner" : "/owner?view=done"} className={`relative rounded-full px-4 py-1.5 ${view === v ? "text-ink" : "text-ink-soft"}`}>
              {view === v && <motion.span layoutId="orders-view" className="absolute inset-0 rounded-full bg-white shadow-soft" />}
              <span className="relative">{v === "open" ? "Open" : "Finished"}</span>
            </Link>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="Cash today" value={peso(summary.cash_cents)} />
        <Stat label="Paid orders today" value={String(summary.paid)} />
        <Stat label="Open now" value={String(summary.open)} highlight={summary.open > 0} />
      </div>

      {view === "open" ? (
        <>
          <div className="flex gap-1.5 md:hidden">
            {COLUMNS.map((c) => (
              <button
                key={c.status}
                type="button"
                onClick={() => setMobileCol(c.status)}
                className={`relative flex-1 rounded-full py-2 text-sm font-semibold ${mobileCol === c.status ? "text-white" : "bg-white text-ink-soft"}`}
              >
                {mobileCol === c.status && <motion.span layoutId="mobile-col" className="absolute inset-0 rounded-full bg-ink" />}
                <span className="relative">
                  {c.title} · {grouped[c.status].length}
                </span>
              </button>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {COLUMNS.map((c) => (
              <section key={c.status} className={`${mobileCol === c.status ? "block" : "hidden"} md:block`} aria-label={`${c.title} orders`}>
                <h2 className="mb-3 hidden items-center gap-2 text-lg font-bold md:flex">
                  <span className={`size-2.5 rounded-full ${c.tone}`} />
                  {c.title}
                  <span className="ml-auto rounded-full bg-white px-2.5 py-0.5 text-sm text-ink-soft shadow-soft">{grouped[c.status].length}</span>
                </h2>
                <div className="space-y-3">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {grouped[c.status].map((o) => (
                      <OrderCard key={o.id} order={o} now={now} fresh={fresh.has(o.id)} botReady={botReady} />
                    ))}
                  </AnimatePresence>
                  {grouped[c.status].length === 0 && (
                    <div className="rounded-3xl border-2 border-dashed border-line p-6 text-center text-sm text-ink-soft">
                      {c.status === "new" ? "No new orders yet" : c.status === "preparing" ? "Nothing cooking" : "Nothing waiting for pick up"}
                    </div>
                  )}
                </div>
              </section>
            ))}
          </div>
        </>
      ) : (
        <div className="card divide-y divide-line overflow-hidden">
          {orders.length === 0 && <p className="p-6 text-center text-sm text-ink-soft">No finished orders yet.</p>}
          {orders.map((o) => (
            <DoneRow key={o.id} order={o} botReady={botReady} />
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`card p-3.5 sm:p-4 ${highlight ? "bg-clay-50" : ""}`}>
      <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft sm:text-xs">{label}</div>
      <motion.div key={value} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-1 font-display text-xl font-bold sm:text-2xl">
        {value}
      </motion.div>
    </div>
  );
}

function useStatusAction() {
  const [pending, start] = useTransition();
  const toast = useToast();
  const run = (id: number, status: OrderStatus, message?: string) =>
    start(async () => {
      const fd = new FormData();
      fd.set("id", String(id));
      fd.set("status", status);
      await updateOrderStatus(fd);
      if (message) toast(message);
    });
  return { pending, run };
}

/** Sends this order's invoice and the payment QR to the customer's Discord. Only for signed-in customers. */
function InvoiceButton({ order: o, botReady, compact }: { order: Order; botReady: boolean; compact?: boolean }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  if (!o.discord_username || !botReady) return null;
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await sendInvoice(o.id);
          toast(r.message, r.ok ? "ok" : "error");
        })
      }
      className={compact ? "inline-flex items-center gap-1 text-xs font-semibold text-[#4752c4] hover:underline" : "btn w-full border border-[#5865F2]/30 bg-[#eef0ff] text-[#3c45a5] hover:bg-[#e2e5ff]"}
      data-testid="send-invoice"
    >
      <DiscordMark className={compact ? "size-3.5" : "size-4"} />
      {pending ? "Sending…" : o.invoice_sent_at ? (compact ? "Resend invoice" : "Invoice sent · send again") : "Send invoice on Discord"}
    </button>
  );
}

function OrderCard({ order: o, now, fresh, botReady }: { order: Order; now: number; fresh: boolean; botReady: boolean }) {
  const next = NEXT[o.status];
  const { pending, run } = useStatusAction();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const late = o.status !== "ready" && now - new Date(o.created_at).getTime() > 20 * 60000;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: -12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.18 } }}
      className={`card p-4 ${fresh ? "animate-pulse-ring ring-2 ring-clay-500" : ""} ${pending ? "opacity-60" : ""}`}
      data-testid="order-card"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-display text-lg font-bold">#{o.id}</span>
            <span className="truncate font-semibold">{o.customer_name}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-soft">
            <span className="chip bg-cream-2 px-2 py-0.5 text-ink">{o.order_type === "pickup" ? "Pick up" : `Dine in${o.table_no ? ` · table ${o.table_no}` : ""}`}</span>
            <span className={`inline-flex items-center gap-1 ${late ? "font-semibold text-red-600" : ""}`}>
              <Clock className="size-3" /> {ago(o.created_at, now)}
            </span>
            {o.discord_username && (
              <span className="chip bg-[#eef0ff] px-2 py-0.5 text-[#4752c4]" title="Signed in with Discord">
                <DiscordMark className="size-3" /> @{o.discord_username}
              </span>
            )}
            {o.phone && (
              <a href={`tel:${o.phone}`} className="inline-flex items-center gap-1 hover:text-ink">
                <Phone className="size-3" /> {o.phone}
              </a>
            )}
          </div>
        </div>
        <div className="text-right">
          <div className="font-display text-lg font-bold">{peso(o.total_cents)}</div>
          <div className="text-[11px] text-ink-soft">cash</div>
        </div>
      </div>

      <ul className="mt-3 space-y-1 rounded-2xl bg-cream/70 p-3 text-sm">
        {o.items.map((i, idx) => (
          <li key={idx} className="flex gap-2">
            <span className="w-6 font-bold text-clay-600">{i.qty}×</span>
            <span className="flex-1">
              {i.name}
              {i.addons.length > 0 && <span className="block text-xs font-semibold text-clay-700">+ {i.addons.map((a) => a.name).join(", ")}</span>}
            </span>
          </li>
        ))}
      </ul>
      {o.note && (
        <p className="mt-2 flex gap-2 rounded-2xl bg-turmeric-soft px-3 py-2 text-sm">
          <StickyNote className="mt-0.5 size-4 shrink-0 text-clay-700" /> {o.note}
        </p>
      )}

      <div className="mt-3">
        <InvoiceButton order={o} botReady={botReady} />
      </div>
      <div className="mt-2 flex gap-2">
        {next && (
          <button type="button" disabled={pending} onClick={() => run(o.id, next.status, `#${o.id} ${next.done}`)} className={`flex-1 ${next.status === "completed" ? "btn bg-leaf text-white hover:bg-leaf/90" : "btn-primary"}`}>
            {next.status === "completed" && <Banknote className="size-4" />}
            {next.label}
          </button>
        )}
        <AnimatePresence mode="wait" initial={false}>
          {confirmCancel ? (
            <motion.div key="confirm" initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="flex gap-1">
              <button type="button" onClick={() => run(o.id, "cancelled", `#${o.id} cancelled`)} className="btn bg-red-600 px-3 text-white hover:bg-red-700">
                Cancel order
              </button>
              <button type="button" aria-label="Keep order" onClick={() => setConfirmCancel(false)} className="btn-ghost px-3">
                <X className="size-4" />
              </button>
            </motion.div>
          ) : (
            <motion.button key="cancel" type="button" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setConfirmCancel(true)} className="btn-ghost px-4 text-ink-soft" aria-label={`Cancel order ${o.id}`}>
              Cancel
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </motion.article>
  );
}

function DoneRow({ order: o, botReady }: { order: Order; botReady: boolean }) {
  const { pending, run } = useStatusAction();
  const cancelled = o.status === "cancelled";
  return (
    <div className={`flex flex-wrap items-center gap-3 p-4 ${pending ? "opacity-60" : ""}`}>
      <span className="font-display font-bold">#{o.id}</span>
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold">{o.customer_name}</div>
        <div className="truncate text-xs text-ink-soft">
          {localTime(o.created_at)} · {o.items.map((i) => `${i.qty}× ${i.name}${i.addons.length ? ` (+ ${i.addons.map((a) => a.name).join(", ")})` : ""}`).join(", ")}
        </div>
      </div>
      <span className={`chip ${cancelled ? "bg-red-50 text-red-700 line-through" : "bg-leaf-soft text-leaf"}`}>{STATUS_LABEL[o.status]}</span>
      <span className="w-24 text-right font-bold tabular-nums">{peso(o.total_cents)}</span>
      {!cancelled && <InvoiceButton order={o} botReady={botReady} compact />}
      <button
        type="button"
        disabled={pending}
        onClick={() => run(o.id, cancelled ? "new" : "ready", cancelled ? `#${o.id} reopened` : `#${o.id} moved back to Ready`)}
        className="inline-flex items-center gap-1 text-xs font-semibold text-ink-soft hover:text-ink"
      >
        <RotateCcw className="size-3.5" /> {cancelled ? "Reopen" : "Undo paid"}
      </button>
    </div>
  );
}
