import { Suspense } from "react";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { Banknote, ScanLine } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { publicUrl } from "@/lib/publicUrl";
import QrActions from "@/components/owner/QrActions";

export const metadata = { title: "QR code" };

export default function QrPage() {
  return (
    <Suspense fallback={<div className="skeleton mx-auto h-[560px] max-w-sm" />}>
      <Qr />
    </Suspense>
  );
}

async function orderUrl(): Promise<string> {
  // Set PUBLIC_URL once the app is hosted (e.g. https://order.abenfoodhouse.com) so the QR never changes.
  const base = publicUrl();
  if (base) return `${base}/order`;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}/order`;
}

async function Qr() {
  await requireOwner();
  const url = await orderUrl();
  const shop = getSettings();
  const svg = await QRCode.toString(url, { type: "svg", margin: 0, width: 280, errorCorrectionLevel: "M", color: { dark: "#2b1d14", light: "#ffffff" } });
  const png = await QRCode.toDataURL(url, { margin: 2, width: 1024, errorCorrectionLevel: "M", color: { dark: "#2b1d14", light: "#ffffff" } });
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
      <div className="no-print lg:order-2">
        <h1 className="text-3xl font-extrabold">QR code</h1>
        <p className="mt-1 text-sm text-ink-soft">Print this and place it on tables and at the counter. Scanning it opens your menu.</p>
        <QrActions url={url} png={png} />
        {!publicUrl() && (
          <p className="mt-4 rounded-2xl bg-turmeric-soft p-3 text-xs text-ink">
            This code points to the address you opened this page with. Set PUBLIC_URL after hosting so printed codes keep working.
          </p>
        )}
      </div>

      {/* The poster: this is what gets printed */}
      <article className="mx-auto w-full max-w-sm animate-fade-up overflow-hidden rounded-[32px] bg-white shadow-lift print:max-w-none print:rounded-none print:shadow-none lg:order-1">
        <div className="banig px-8 pt-10 pb-16 text-center text-white">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-white/75">Order here</div>
          <h2 className="mt-2 text-4xl font-extrabold leading-tight">{shop.shop_name}</h2>
          {shop.tagline && <p className="mt-2 text-sm text-white/85">{shop.tagline}</p>}
        </div>
        <div className="-mt-10 px-8 pb-8 text-center">
          <div className="relative mx-auto w-fit rounded-3xl bg-white p-4 shadow-lift">
            <span className="absolute -left-1 -top-1 size-8 rounded-tl-2xl border-l-4 border-t-4 border-clay-500" />
            <span className="absolute -right-1 -top-1 size-8 rounded-tr-2xl border-r-4 border-t-4 border-clay-500" />
            <span className="absolute -bottom-1 -left-1 size-8 rounded-bl-2xl border-b-4 border-l-4 border-clay-500" />
            <span className="absolute -bottom-1 -right-1 size-8 rounded-br-2xl border-b-4 border-r-4 border-clay-500" />
            <div className="w-56" dangerouslySetInnerHTML={{ __html: svg }} />
          </div>
          <div className="mt-6 flex items-center justify-center gap-2 font-display text-xl font-bold">
            <ScanLine className="size-6 text-clay-500" /> Scan to see the menu
          </div>
          <div className="mt-3 flex items-center justify-center gap-2 text-sm text-ink-soft">
            <Banknote className="size-4" /> Order on your phone · Pay cash when served
          </div>
          <p className="mt-4 break-all text-[11px] text-ink-soft/70">{url}</p>
        </div>
      </article>
    </div>
  );
}
