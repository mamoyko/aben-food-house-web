"use client";

import Link from "next/link";
import { motion } from "motion/react";

export default function SegmentLinks({ id, active, items }: { id: string; active: string; items: { key: string; label: string; href: string }[] }) {
  return (
    <div className="flex rounded-full bg-cream-2 p-1 text-sm font-semibold">
      {items.map((it) => (
        <Link key={it.key} href={it.href} className={`relative rounded-full px-4 py-1.5 ${active === it.key ? "text-ink" : "text-ink-soft hover:text-ink"}`}>
          {active === it.key && <motion.span layoutId={id} className="absolute inset-0 rounded-full bg-white shadow-soft" />}
          <span className="relative">{it.label}</span>
        </Link>
      ))}
    </div>
  );
}
