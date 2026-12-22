import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SHOP_NAME } from "@/lib/shop";

export const metadata: Metadata = {
  title: SHOP_NAME,
  description: `Order online at ${SHOP_NAME}. Pay cash.`,
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
