import { Suspense } from "react";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { requireOwner } from "@/lib/auth";
import { SHOP_NAME } from "@/lib/shop";
import PrintButton from "./PrintButton";
import { publicUrl } from "@/lib/publicUrl";

export default function QrPage() {
  return (
    <Suspense fallback={<p className="text-stone-500">Making QR code…</p>}>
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
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, width: 320, errorCorrectionLevel: "M" });
  const png = await QRCode.toDataURL(url, { margin: 2, width: 1024, errorCorrectionLevel: "M" });
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 text-center">
      <div className="card flex w-full flex-col items-center gap-3 p-8">
        <h1 className="text-3xl font-bold">{SHOP_NAME}</h1>
        <p className="text-lg">Scan to see the menu & order</p>
        <div className="w-72" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="text-sm text-stone-600">Pay cash when your order is served</p>
        <p className="break-all text-xs text-stone-400">{url}</p>
      </div>
      <div className="no-print flex gap-2">
        <PrintButton />
        <a href={png} download="aben-foodhouse-qr.png" className="btn-outline">
          Download PNG
        </a>
      </div>
      {!publicUrl() && (
        <p className="no-print text-xs text-stone-500">
          This QR points to the address you opened this page with. Set PUBLIC_URL after hosting so printed codes keep working.
        </p>
      )}
    </div>
  );
}
