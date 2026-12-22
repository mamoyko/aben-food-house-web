"use server";

import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { checkPassword, endSession, ownerPasswordMissing, requireOwner, startSession } from "@/lib/auth";
import { createOrder, deleteMenuItem, saveMenuItem, setMenuAvailability, setOrderStatus } from "@/lib/data";
import { STATUSES, type OrderStatus } from "@/lib/format";

function text(fd: FormData, key: string, max = 200): string {
  return String(fd.get(key) ?? "").trim().slice(0, max);
}

/* ---------- customer ---------- */

export type PlaceOrderState = { error?: string };

export async function placeOrder(_prev: PlaceOrderState, fd: FormData): Promise<PlaceOrderState> {
  const customer_name = text(fd, "customer_name", 80);
  const phone = text(fd, "phone", 30);
  const order_type = text(fd, "order_type", 20) === "pickup" ? "pickup" : "dine-in";
  const table_no = text(fd, "table_no", 20);
  const note = text(fd, "note", 300);
  let lines: { menu_item_id: number; qty: number }[] = [];
  try {
    const parsed = JSON.parse(String(fd.get("cart") ?? "[]")) as { id: number; qty: number }[];
    lines = parsed
      .map((l) => ({ menu_item_id: Math.trunc(Number(l.id)), qty: Math.trunc(Number(l.qty)) }))
      .filter((l) => l.menu_item_id > 0 && l.qty > 0 && l.qty <= 50);
  } catch {
    return { error: "Your cart could not be read. Please try again." };
  }
  if (!customer_name) return { error: "Please enter your name." };
  if (lines.length === 0) return { error: "Please add at least one item." };

  let token: string;
  try {
    token = createOrder({ customer_name, phone, order_type, table_no, note, lines }).token;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not place the order." };
  }
  revalidatePath("/owner");
  redirect(`/order/${token}`);
}

/* ---------- owner ---------- */

export type LoginState = { error?: string };

export async function login(_prev: LoginState, fd: FormData): Promise<LoginState> {
  if (ownerPasswordMissing()) return { error: "The owner password isn't set on the server yet. Add OWNER_PASSWORD in the hosting settings." };
  if (!checkPassword(String(fd.get("password") ?? ""))) return { error: "Wrong password." };
  await startSession();
  redirect("/owner");
}

export async function logout() {
  await endSession();
  redirect("/owner/login");
}

export type MenuFormState = { error?: string; ok?: boolean };

export async function saveMenu(_prev: MenuFormState, fd: FormData): Promise<MenuFormState> {
  await requireOwner();
  const id = Number(fd.get("id") || 0) || undefined;
  const name = text(fd, "name", 80);
  const description = text(fd, "description", 300);
  const category = text(fd, "category", 40) || "Others";
  const price = Number(String(fd.get("price") ?? "").replace(/,/g, ""));
  if (!name) return { error: "Name is required." };
  if (!Number.isFinite(price) || price < 0) return { error: "Enter a valid price." };
  saveMenuItem({ id, name, description, category, price_cents: Math.round(price * 100), available: fd.get("available") === "on" });
  revalidatePath("/owner/menu");
  revalidatePath("/order");
  if (id) redirect("/owner/menu");
  return { ok: true };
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

export async function updateOrderStatus(fd: FormData) {
  await requireOwner();
  const status = String(fd.get("status")) as OrderStatus;
  if (!STATUSES.includes(status)) return;
  setOrderStatus(Number(fd.get("id")), status);
  refresh();
}
