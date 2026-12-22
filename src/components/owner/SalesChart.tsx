"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { peso } from "@/lib/format";

type Bar = { key: string; label: string; full: string; value: number; href: string };

/** Simple animated bar chart. Tap a bar to see that day, week or month. */
export default function SalesChart({ bars, selected }: { bars: Bar[]; selected: string }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <div>
      <div className="flex h-48 items-end gap-1.5 sm:gap-2" role="list" aria-label="Cash per period">
        {bars.map((b, i) => {
          const h = (b.value / max) * 100;
          const isSel = b.key === selected;
          return (
            <Link
              key={b.key}
              href={b.href}
              role="listitem"
              aria-label={`${b.full}: ${peso(b.value)}`}
              title={`${b.full}: ${peso(b.value)}`}
              className="group relative flex h-full flex-1 flex-col justify-end"
            >
              <span className="pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-[11px] font-semibold text-cream opacity-0 transition group-hover:opacity-100">
                {peso(b.value)}
              </span>
              <motion.span
                initial={{ height: 0 }}
                animate={{ height: `${Math.max(h, b.value ? 3 : 1.5)}%` }}
                transition={{ type: "spring", stiffness: 140, damping: 20, delay: i * 0.025 }}
                className={`block w-full rounded-t-lg ${isSel ? "bg-clay-500" : b.value ? "bg-clay-100 group-hover:bg-clay-500/60" : "bg-cream-2"}`}
              />
            </Link>
          );
        })}
      </div>
      <div className="mt-2 flex gap-1.5 sm:gap-2">
        {bars.map((b, i) => (
          <span key={b.key} className={`flex-1 truncate text-center text-[10px] ${b.key === selected ? "font-bold text-ink" : "text-ink-soft"} ${i % 2 && bars.length > 8 ? "max-sm:invisible" : ""}`}>
            {b.label}
          </span>
        ))}
      </div>
    </div>
  );
}
