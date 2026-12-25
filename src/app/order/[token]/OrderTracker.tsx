"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { Banknote, Check, ChefHat, CircleX, ClipboardList, PartyPopper, Plus, QrCode } from "lucide-react";
import AutoRefresh from "@/components/AutoRefresh";
import { localTime, peso, STATUS_LABEL, type OrderStatus } from "@/lib/format";

type Order = {
  id: number;
  customer_name: string;
  order_type: string;
  table_no: string;
  note: string;
  status: OrderStatus;
  total_cents: number;
  created_at: string;
  items: { name: string; price_cents: number; qty: number; addons: { name: string; price_cents: number }[]; addons_cents: number }[];
};

const STEPS: { key: OrderStatus; label: string; icon: typeof Check }[] = [
  { key: "new", label: "Received", icon: ClipboardList },
  { key: "preparing", label: "Cooking", icon: ChefHat },
  { key: "ready", label: "Ready", icon: PartyPopper },
  { key: "completed", label: "Paid", icon: Banknote },
];

const MESSAGE: Record<OrderStatus, string> = {
  new: "We received your order. The kitchen will start on it shortly.",
  preparing: "Your food is being cooked right now.",
  ready: "Your order is ready! Please pay cash at the counter.",
  completed: "Paid and done. Salamat po! Enjoy your meal.",
  cancelled: "This order was cancelled. Please ask our staff if this is a mistake.",
};

export default function OrderTracker({
  order,
  shopName,
  justPlaced,
  payment,
}: {
  order: Order;
  shopName: string;
  justPlaced: boolean;
  payment: { note: string; qr_version: number };
}) {
  const stepIndex = STEPS.findIndex((s) => s.key === order.status);
  const cancelled = order.status === "cancelled";
  const live = ["new", "preparing", "ready"].includes(order.status);
  const prev = useRef(order.status);

  // A fresh order empties the saved cart.
  useEffect(() => {
    if (justPlaced) {
      localStorage.removeItem("afh-cart-v2");
      localStorage.removeItem("afh-cart");
    }
  }, [justPlaced]);

  // A short buzz when the food becomes ready, on phones that allow it.
  useEffect(() => {
    if (prev.current !== order.status && order.status === "ready") navigator.vibrate?.([120, 60, 120]);
    prev.current = order.status;
  }, [order.status]);

  return (
    <div className="flex-1 pb-10">
      {live && <AutoRefresh seconds={8} />}
      <header className="banig px-5 pt-8 pb-24 text-white">
        <div className="mx-auto max-w-md">
          <p className="text-sm text-white/80">{shopName}</p>
          <h1 className="text-2xl font-extrabold">Order #{order.id}</h1>
          <p className="text-sm text-white/80">
            {order.customer_name} · {order.order_type === "pickup" ? "Pick up" : `Dine in${order.table_no ? `, table ${order.table_no}` : ""}`} · {localTime(order.created_at)}
          </p>
        </div>
      </header>

      <main className="mx-auto -mt-16 max-w-md space-y-4 px-4">
        <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="card p-5" aria-live="polite">
          {cancelled ? (
            <div className="flex items-center gap-3">
              <span className="grid size-12 place-items-center rounded-full bg-red-50 text-red-600">
                <CircleX className="size-6" />
              </span>
              <div>
                <div className="text-lg font-bold">{STATUS_LABEL.cancelled}</div>
                <p className="text-sm text-ink-soft">{MESSAGE.cancelled}</p>
              </div>
            </div>
          ) : (
            <>
              <motion.div key={order.status} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                <div className="font-display text-2xl font-bold">{STATUS_LABEL[order.status]}</div>
                <p className="mt-1 text-sm text-ink-soft">{MESSAGE[order.status]}</p>
              </motion.div>
              <ol className="mt-6 grid grid-cols-4">
                {STEPS.map((s, i) => {
                  const done = i < stepIndex;
                  const current = i === stepIndex;
                  const Icon = done ? Check : s.icon;
                  return (
                    <li key={s.key} className="relative flex flex-col items-center gap-2 text-center">
                      {i > 0 && (
                        <div className="absolute right-1/2 top-5 h-1 w-full -translate-y-1/2 rounded-full bg-cream-2">
                          <motion.div
                            className="h-full rounded-full bg-clay-500"
                            initial={{ width: 0 }}
                            animate={{ width: i <= stepIndex ? "100%" : "0%" }}
                            transition={{ duration: 0.6, delay: 0.1 * i }}
                          />
                        </div>
                      )}
                      <motion.span
                        initial={false}
                        animate={{ scale: current ? 1.1 : 1 }}
                        className={`relative z-10 grid size-10 place-items-center rounded-full border-2 ${
                          done ? "border-clay-500 bg-clay-500 text-white" : current ? "animate-pulse-ring border-clay-500 bg-white text-clay-600" : "border-line bg-white text-ink-soft/50"
                        }`}
                      >
                        <Icon className="size-5" />
                      </motion.span>
                      <span className={`text-[11px] font-semibold ${current ? "text-ink" : "text-ink-soft"}`}>{s.label}</span>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </motion.section>

        <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="card p-5">
          <h2 className="mb-3 text-lg font-bold">Receipt</h2>
          <ul className="space-y-2 text-sm">
            {order.items.map((i, idx) => (
              <li key={idx} className="flex justify-between gap-3">
                <span>
                  <span className="font-semibold">{i.qty}×</span> {i.name}
                  {i.addons.length > 0 && (
                    <span className="block pl-6 text-xs text-ink-soft">
                      {i.addons.map((a) => `+ ${a.name} ${peso(a.price_cents)}`).join(" · ")}
                    </span>
                  )}
                </span>
                <span className="tabular-nums">{peso(i.qty * (i.price_cents + i.addons_cents))}</span>
              </li>
            ))}
          </ul>
          {order.note && <p className="mt-3 rounded-2xl bg-turmeric-soft px-3 py-2 text-sm">Note: {order.note}</p>}
          <div className="mt-4 flex items-baseline justify-between border-t border-dashed border-line pt-3">
            <span className="text-sm text-ink-soft">Total to pay in cash</span>
            <span className="font-display text-2xl font-bold">{peso(order.total_cents)}</span>
          </div>
        </motion.section>

        {live && payment.qr_version > 0 && (
          <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14 }} className="card p-5 text-center" data-testid="pay-by-qr">
            <h2 className="flex items-center justify-center gap-2 text-lg font-bold">
              <QrCode className="size-5 text-clay-500" /> Pay by QR
            </h2>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/payment-qr?v=${payment.qr_version}`} alt="Payment QR code" className="mx-auto mt-3 w-56 rounded-2xl border border-line bg-white p-2" />
            <p className="mt-3 font-display text-xl font-bold">{peso(order.total_cents)}</p>
            {payment.note && <p className="mt-1 text-sm text-ink-soft">{payment.note}</p>}
            <p className="mt-2 text-xs text-ink-soft">Or pay cash at the counter. Our staff confirm your payment.</p>
          </motion.section>
        )}
        {live && <p className="text-center text-xs text-ink-soft">This page updates by itself. Keep it open.</p>}
        <Link href="/order" className="btn-ghost w-full py-3">
          <Plus className="size-4" /> Order more
        </Link>
      </main>
    </div>
  );
}
