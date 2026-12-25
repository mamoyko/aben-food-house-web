"use server";

import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { checkPassword, endSession, ownerPasswordMissing, requireOwner, startSession } from "@/lib/auth";
import {
  createOrder,
  deleteMenuItem,
  getSettings,
  saveMenuItem,
  saveSettings,
  setMenuAvailability,
  setOrderStatus,
} from "@/lib/data";
import { STATUSES, type OrderStatus } from "@/lib/format";
import { currentCustomer, endCustomerSession } from "@/lib/customer";
import { discordBotEnabled, sendDiscordDm } from "@/lib/discord";
import { getOrderForInvoice, getPaymentInfo, getPaymentQr, markInvoiceSent, savePayment } from "@/lib/data";
import { peso } from "@/lib/format";
import { publicUrl } from "@/lib/publicUrl";

function text(fd: FormData, key: string, max = 200): string {
  return String(fd.get(key) ?? "").trim().slice(0, max);
}

/* ---------- customer ---------- */

export type PlaceOrderState = { error?: string };

export async function placeOrder(_prev: PlaceOrderState, fd: FormData): Promise<PlaceOrderState> {
  if (!getSettings().accepting_orders) {
    return { error: "Sorry, we're not taking online orders right now. Please order at the counter." };
  }
  const customer_name = text(fd, "customer_name", 80);
  const phone = text(fd, "phone", 30);
  const order_type = text(fd, "order_type", 20) === "pickup" ? "pickup" : "dine-in";
  const table_no = order_type === "dine-in" ? text(fd, "table_no", 20) : "";
  const note = text(fd, "note", 300);
  let lines: { menu_item_id: number; qty: number; addon_ids: number[] }[] = [];
  try {
    const parsed = JSON.parse(String(fd.get("cart") ?? "[]")) as { id: number; qty: number; addons?: number[] }[];
    if (!Array.isArray(parsed) || parsed.length > 100) throw new Error();
    lines = parsed
      .map((l) => ({
        menu_item_id: Math.trunc(Number(l.id)),
        qty: Math.trunc(Number(l.qty)),
        addon_ids: (Array.isArray(l.addons) ? l.addons : []).slice(0, 20).map((a) => Math.trunc(Number(a))).filter((a) => a > 0),
      }))
      .filter((l) => l.menu_item_id > 0 && l.qty > 0 && l.qty <= 50);
  } catch {
    return { error: "Your cart could not be read. Please try again." };
  }
  if (!customer_name) return { error: "Please enter your name." };
  if (lines.length === 0) return { error: "Please add at least one item." };

  let token: string;
  try {
    const customer = await currentCustomer(); // null when ordering as a guest
    token = createOrder({ customer_name, phone, order_type, table_no, note, lines, customer_id: customer?.id ?? null }).token;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not place the order." };
  }
  revalidatePath("/owner");
  redirect(`/order/${token}?new=1`);
}

export async function customerSignOut() {
  await endCustomerSession();
  redirect("/order");
}

/* ---------- owner: sign-in ---------- */

export type LoginState = { error?: string; at?: number };

export async function login(_prev: LoginState, fd: FormData): Promise<LoginState> {
  if (ownerPasswordMissing()) return { error: "The owner password isn't set on the server yet. Add OWNER_PASSWORD in the hosting settings." };
  if (!checkPassword(String(fd.get("password") ?? ""))) return { error: "Wrong password.", at: Date.now() };
  await startSession();
  redirect("/owner");
}

export async function logout() {
  await endSession();
  redirect("/owner/login");
}

/* ---------- owner: menu ---------- */

export type MenuFormState = { error?: string; ok?: boolean; savedAt?: number };

const MAX_IMAGE_BYTES = 1_500_000;

function parseImage(fd: FormData): { data: Buffer; type: string } | null | undefined {
  if (fd.get("remove_image") === "1") return null;
  const raw = String(fd.get("image_data") ?? "");
  if (!raw) return undefined;
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(raw);
  if (!m) throw new Error("That photo could not be read. Please try a JPG or PNG.");
  const data = Buffer.from(m[2], "base64");
  if (data.length > MAX_IMAGE_BYTES) throw new Error("That photo is too large. Please pick a smaller one.");
  return { data, type: m[1] };
}

export async function saveMenu(_prev: MenuFormState, fd: FormData): Promise<MenuFormState> {
  await requireOwner();
  const id = Number(fd.get("id") || 0) || undefined;
  const name = text(fd, "name", 80);
  const description = text(fd, "description", 300);
  const category = text(fd, "category", 40) || "Others";
  const price = Number(String(fd.get("price") ?? "").replace(/[,₱\s]/g, ""));
  if (!name) return { error: "Name is required." };
  if (!Number.isFinite(price) || price < 0 || price > 1_000_000) return { error: "Enter a valid price." };
  let image;
  try {
    image = parseImage(fd);
  } catch (e) {
    return { error: (e as Error).message };
  }
  let addons: { id?: number; name: string; price_cents: number; available: boolean }[] | undefined;
  if (fd.has("addons")) {
    try {
      const raw = JSON.parse(String(fd.get("addons"))) as { id?: number; name?: string; price?: string | number; available?: boolean }[];
      if (!Array.isArray(raw) || raw.length > 30) throw new Error();
      addons = [];
      for (const a of raw) {
        const aname = String(a.name ?? "").trim().slice(0, 60);
        const aprice = Number(String(a.price ?? "").replace(/[,₱\s]/g, "") || 0);
        if (!aname) continue; // empty rows are ignored
        if (!Number.isFinite(aprice) || aprice < 0 || aprice > 100_000) return { error: `Enter a valid price for the add-on “${aname}”.` };
        addons.push({ id: Number(a.id) || undefined, name: aname, price_cents: Math.round(aprice * 100), available: a.available !== false });
      }
    } catch {
      return { error: "The add-ons could not be read. Please try again." };
    }
  }
  saveMenuItem({ id, name, description, category, price_cents: Math.round(price * 100), available: fd.get("available") === "on", image, addons });
  revalidatePath("/owner/menu");
  revalidatePath("/order");
  return { ok: true, savedAt: Date.now() };
}

export async function toggleAvailable(fd: FormData) {
  await requireOwner();
  setMenuAvailability(Number(fd.get("id")), fd.get("available") === "1");
  revalidatePath("/order");
  refresh();
}

export async function removeMenuItem(fd: FormData) {
  await requireOwner();
  deleteMenuItem(Number(fd.get("id")));
  revalidatePath("/order");
  refresh();
}

/* ---------- owner: orders ---------- */

export async function updateOrderStatus(fd: FormData) {
  await requireOwner();
  const status = String(fd.get("status")) as OrderStatus;
  if (!STATUSES.includes(status)) return;
  setOrderStatus(Number(fd.get("id")), status);
  refresh();
}

/* ---------- owner: shop settings ---------- */

export type SettingsState = { error?: string; ok?: boolean; savedAt?: number };

export async function saveShop(_prev: SettingsState, fd: FormData): Promise<SettingsState> {
  await requireOwner();
  const shop_name = text(fd, "shop_name", 60);
  const tagline = text(fd, "tagline", 120);
  if (!shop_name) return { error: "Shop name is required." };
  saveSettings({ shop_name, tagline });
  revalidatePath("/", "layout");
  return { ok: true, savedAt: Date.now() };
}

export async function setAcceptingOrders(fd: FormData) {
  await requireOwner();
  saveSettings({ accepting_orders: fd.get("accepting") === "1" });
  revalidatePath("/order");
  refresh();
}

/* ---------- owner: payment QR ---------- */

export type PaymentState = { error?: string; ok?: boolean; savedAt?: number };

export async function savePaymentSettings(_prev: PaymentState, fd: FormData): Promise<PaymentState> {
  await requireOwner();
  const note = text(fd, "payment_note", 200);
  let qr: { data: Buffer; type: string } | null | undefined;
  if (fd.get("remove_qr") === "1") qr = null;
  else {
    const raw = String(fd.get("qr_data") ?? "");
    if (raw) {
      const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(raw);
      if (!m) return { error: "That picture could not be read. Please try a PNG or JPG." };
      const data = Buffer.from(m[2], "base64");
      if (data.length > MAX_IMAGE_BYTES) return { error: "That picture is too large. Please pick a smaller one." };
      qr = { data, type: m[1] };
    }
  }
  savePayment({ note, qr });
  revalidatePath("/owner/settings");
  return { ok: true, savedAt: Date.now() };
}

/* ---------- owner: send the invoice on Discord ---------- */

export type InvoiceResult = { ok: boolean; message: string };

export async function sendInvoice(orderId: number): Promise<InvoiceResult> {
  await requireOwner();
  const order = getOrderForInvoice(Math.trunc(Number(orderId)));
  if (!order) return { ok: false, message: "That order wasn't found." };
  if (!order.discord_id) return { ok: false, message: "This customer ordered as a guest, so there's no Discord account to send to." };
  if (!discordBotEnabled()) return { ok: false, message: "The Discord bot isn't set up yet. Add DISCORD_BOT_TOKEN on Railway (see DISCORD.md)." };

  const shop = getSettings();
  const pay = getPaymentInfo();
  const qr = pay.qr_version ? getPaymentQr() : undefined;
  const lines = order.items.map((i) => {
    const extra = i.addons.length ? ` (+ ${i.addons.map((a) => a.name).join(", ")})` : "";
    return `${i.qty}× ${i.name}${extra} — ${peso(i.qty * (i.price_cents + i.addons_cents))}`;
  });
  const base = publicUrl();
  const embed: Record<string, unknown> = {
    title: `Invoice · Order #${order.id}`,
    description: lines.join("\n").slice(0, 3500),
    color: 0xc8430f,
    fields: [
      { name: "Total", value: peso(order.total_cents), inline: true },
      { name: "Order", value: order.order_type === "pickup" ? "Pick up" : `Dine in${order.table_no ? `, table ${order.table_no}` : ""}`, inline: true },
      { name: "How to pay", value: (pay.note || (qr ? "Scan the QR code below, or pay cash at the counter." : "Pay cash at the counter.")).slice(0, 1000) },
    ],
    footer: { text: shop.shop_name },
    timestamp: new Date(order.created_at).toISOString(),
  };
  if (base) embed.url = `${base}/order/${order.token}`;
  const ext = qr?.type === "image/jpeg" ? "jpg" : qr?.type === "image/webp" ? "webp" : "png";
  if (qr) embed.image = { url: `attachment://payment-qr.${ext}` };

  const result = await sendDiscordDm(order.discord_id, {
    content: `Hi ${order.customer_name}! Here's your invoice from ${shop.shop_name}.`.slice(0, 1800),
    embed,
    file: qr ? { name: `payment-qr.${ext}`, data: qr.data, type: qr.type } : undefined,
  });
  if (!result.ok) return { ok: false, message: result.error };
  markInvoiceSent(order.id);
  refresh();
  return { ok: true, message: `Invoice for #${order.id} sent to @${order.discord_username} on Discord` };
}
