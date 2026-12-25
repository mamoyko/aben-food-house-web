"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { ImagePlus, QrCode } from "lucide-react";
import { savePaymentSettings, type PaymentState } from "@/app/actions";
import { useToast } from "@/components/ui/Toast";
import { DiscordMark } from "@/components/ui/Discord";

/** Keeps QR codes sharp: PNG, at most 1000px a side. */
async function readQr(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = scale === 1;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

export default function PaymentForm({ info, botReady }: { info: { note: string; qr_version: number }; botReady: boolean }) {
  const [state, action, pending] = useActionState<PaymentState, FormData>(savePaymentSettings, {});
  const [note, setNote] = useState(info.note);
  const [qr, setQr] = useState<string | null>(null);
  const [remove, setRemove] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  useEffect(() => {
    if (state.ok) toast("Payment details saved");
  }, [state.savedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const showSaved = !qr && !remove && info.qr_version > 0;
  return (
    <form action={action} className="card space-y-4 p-5">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <QrCode className="size-5 text-clay-500" /> Payment QR
        </h2>
        <p className="text-sm text-ink-soft">
          Upload your GCash, Maya or bank QR. Customers see it on their order page and in invoices you send on Discord. You confirm payments yourself on the orders board.
        </p>
      </div>
      <input type="hidden" name="qr_data" value={qr ?? ""} />
      <input type="hidden" name="remove_qr" value={remove && !qr ? "1" : ""} />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className="group grid aspect-square w-48 place-items-center overflow-hidden rounded-3xl border-2 border-dashed border-line bg-white transition hover:border-clay-500/50"
      >
        {qr ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt="New payment QR" className="size-full object-contain p-2" />
        ) : showSaved ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/payment-qr?v=${info.qr_version}`} alt="Payment QR" className="size-full object-contain p-2" />
        ) : (
          <span className="flex flex-col items-center gap-2 text-sm font-semibold text-ink-soft">
            <ImagePlus className="size-8 text-clay-500 transition group-hover:scale-110" /> Upload QR
          </span>
        )}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            setQr(await readQr(f));
            setRemove(false);
          } catch {
            toast("That picture could not be opened", "error");
          } finally {
            e.target.value = "";
          }
        }}
      />
      {(qr || showSaved) && (
        <button type="button" onClick={() => (setQr(null), setRemove(true))} className="block text-xs font-semibold text-ink-soft hover:text-red-600 hover:underline">
          Remove QR
        </button>
      )}
      <div>
        <label className="label" htmlFor="payment_note">How to pay <span className="font-normal">(shown with the QR)</span></label>
        <input id="payment_note" name="payment_note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} className="input" placeholder="GCash · Aben Foodhouse · send a screenshot when paid" />
      </div>
      <div className={`flex items-start gap-2 rounded-2xl px-4 py-3 text-xs ${botReady ? "bg-[#eef0ff] text-[#3c45a5]" : "bg-turmeric-soft text-ink"}`}>
        <DiscordMark className="mt-0.5 size-4 shrink-0" />
        {botReady
          ? "The Discord bot is set up. Orders from customers signed in with Discord get a Send invoice button."
          : "To send invoices on Discord, set up the Discord bot first (DISCORD_BOT_TOKEN on Railway, see DISCORD.md)."}
      </div>
      {state.error && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{state.error}</p>}
      <button className="btn-primary" disabled={pending}>
        {pending ? "Saving…" : "Save payment details"}
      </button>
    </form>
  );
}
