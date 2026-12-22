"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { ChartColumn, ClipboardList, QrCode, Settings, UtensilsCrossed } from "lucide-react";

const NAV = [
  { href: "/owner", label: "Orders", icon: ClipboardList },
  { href: "/owner/menu", label: "Menu", icon: UtensilsCrossed },
  { href: "/owner/reports", label: "Reports", icon: ChartColumn },
  { href: "/owner/qr", label: "QR code", icon: QrCode },
  { href: "/owner/settings", label: "Shop", icon: Settings },
] as const;

export default function OwnerNav({ variant }: { variant: "side" | "bottom" }) {
  const path = usePathname();
  const isActive = (href: string) => (href === "/owner" ? path === "/owner" : path.startsWith(href));

  if (variant === "side") {
    return (
      <nav className="space-y-1" aria-label="Owner">
        {NAV.map((n) => {
          const active = isActive(n.href);
          return (
            <Link key={n.href} href={n.href} className={`relative flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold transition-colors ${active ? "text-white" : "text-ink-soft hover:bg-cream-2 hover:text-ink"}`}>
              {active && <motion.span layoutId="side-active" className="absolute inset-0 rounded-2xl bg-ink" />}
              <n.icon className="relative size-5" />
              <span className="relative">{n.label}</span>
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="Owner" className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {NAV.map((n) => {
          const active = isActive(n.href);
          return (
            <Link key={n.href} href={n.href} className={`relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold ${active ? "text-clay-600" : "text-ink-soft"}`}>
              {active && <motion.span layoutId="bottom-active" className="absolute top-0 h-1 w-10 rounded-b-full bg-clay-500" />}
              <n.icon className="size-5" />
              {n.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
