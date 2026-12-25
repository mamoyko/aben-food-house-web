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
