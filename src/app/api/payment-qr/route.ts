import { connection } from "next/server";
import { getPaymentQr } from "@/lib/data";

// The payment QR the owner uploaded. Customers see it on their order page and in Discord invoices.
export async function GET() {
  await connection();
  const qr = getPaymentQr();
  if (!qr) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(qr.data), {
    headers: { "Content-Type": qr.type, "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
