"use client";

import { Copy, Download, ExternalLink, Printer } from "lucide-react";
import { useToast } from "@/components/ui/Toast";

export default function QrActions({ url, png }: { url: string; png: string }) {
  const toast = useToast();
  return (
    <div className="mt-5 grid gap-2">
      <button type="button" onClick={() => window.print()} className="btn-primary justify-start">
        <Printer className="size-4" /> Print poster
      </button>
      <a href={png} download="aben-foodhouse-qr.png" className="btn-ghost justify-start">
        <Download className="size-4" /> Download QR as picture
      </a>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            toast("Menu link copied");
          } catch {
            toast("Could not copy the link", "error");
          }
        }}
        className="btn-ghost justify-start"
      >
        <Copy className="size-4" /> Copy menu link
      </button>
      <a href={url} target="_blank" rel="noreferrer" className="btn-ghost justify-start">
        <ExternalLink className="size-4" /> Open the customer menu
      </a>
    </div>
  );
}
