import Link from "next/link";
import { logout } from "@/app/actions";
import { SHOP_NAME } from "@/lib/shop";

const NAV = [
  { href: "/owner", label: "Orders" },
  { href: "/owner/menu", label: "Menu" },
  { href: "/owner/reports", label: "Reports" },
  { href: "/owner/qr", label: "QR code" },
] as const;

export default function OwnerLayout({ children }: LayoutProps<"/owner">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="no-print border-b bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <span className="font-bold">{SHOP_NAME}</span>
          <nav className="flex flex-1 gap-1 text-sm">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-md px-3 py-1.5 hover:bg-stone-100">
                {n.label}
              </Link>
            ))}
          </nav>
          <form action={logout}>
            <button className="text-sm text-stone-500 hover:underline">Sign out</button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 p-4">{children}</main>
    </div>
  );
}
