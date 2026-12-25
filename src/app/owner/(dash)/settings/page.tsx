import { Suspense } from "react";
import { requireOwner } from "@/lib/auth";
import { getPaymentInfo, getSettings } from "@/lib/data";
import { discordBotEnabled } from "@/lib/discord";
import ShopForm from "@/components/owner/ShopForm";
import PaymentForm from "@/components/owner/PaymentForm";

export const metadata = { title: "Shop" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="skeleton h-80 max-w-xl" />}>
      <Settings />
    </Suspense>
  );
}

async function Settings() {
  await requireOwner();
  const s = getSettings();
  return (
    <div className="max-w-xl space-y-5">
      <div>
        <h1 className="text-3xl font-extrabold">Shop</h1>
        <p className="text-sm text-ink-soft">How your shop appears to customers.</p>
      </div>
      <ShopForm shopName={s.shop_name} tagline={s.tagline} />
      <PaymentForm info={getPaymentInfo()} botReady={discordBotEnabled()} />
    </div>
  );
}
