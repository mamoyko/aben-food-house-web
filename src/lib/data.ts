import "server-only";
import crypto from "node:crypto";
import { db } from "./db";
import type { OrderStatus } from "./format";

export type Addon = { id: number; name: string; price_cents: number; available: number };

export type MenuItem = {
  id: number;
  name: string;
  description: string;
  category: string;
  price_cents: number;
  available: number;
  image_version: number; // 0 = no photo
  addons: Addon[];
};

const MENU_COLS =
  "id, name, description, category, price_cents, available, CASE WHEN image IS NULL THEN 0 ELSE image_version END AS image_version";

export type Order = {
  id: number;
  token: string;
  customer_name: string;
  phone: string;
  order_type: string;
  table_no: string;
  note: string;
  status: OrderStatus;
  payment_method: string;
  total_cents: number;
  created_at: string;
  completed_at: string | null;
  customer_id: number | null;
  invoice_sent_at?: string | null;
  discord_username?: string | null;
};

export type ChosenAddon = { name: string; price_cents: number };
/** price_cents is the dish's own price; addons_cents is the add-ons' price for one dish. */
export type OrderLine = { order_id: number; name: string; price_cents: number; qty: number; addons: ChosenAddon[]; addons_cents: number };
export type OrderWithItems = Order & { items: OrderLine[] };

// Manila has no daylight saving, so a fixed offset is exact. Override with TZ_OFFSET_HOURS.
const OFFSET = `${Number(process.env.TZ_OFFSET_HOURS ?? 8) >= 0 ? "+" : ""}${Number(process.env.TZ_OFFSET_HOURS ?? 8)} hours`;

/* ---------- menu ---------- */

function withAddons(items: Omit<MenuItem, "addons">[]): MenuItem[] {
  if (items.length === 0) return [];
  const ids = items.map((i) => i.id);
  const addons = db()
    .prepare(
      `SELECT id, menu_item_id, name, price_cents, available FROM menu_addons WHERE menu_item_id IN (${ids.map(() => "?").join(",")}) ORDER BY sort, id`,
    )
    .all(...ids) as (Addon & { menu_item_id: number })[];
  return items.map((i) => ({
    ...i,
    addons: addons.filter((a) => a.menu_item_id === i.id).map(({ id, name, price_cents, available }) => ({ id, name, price_cents, available })),
  }));
}

export function listMenu(onlyAvailable = false): MenuItem[] {
  const where = onlyAvailable ? "WHERE available = 1" : "";
  return withAddons(db().prepare(`SELECT ${MENU_COLS} FROM menu_items ${where} ORDER BY category, name`).all() as Omit<MenuItem, "addons">[]);
}

export function getMenuItem(id: number): MenuItem | undefined {
  const row = db().prepare(`SELECT ${MENU_COLS} FROM menu_items WHERE id = ?`).get(id) as Omit<MenuItem, "addons"> | undefined;
  return row ? withAddons([row])[0] : undefined;
}

/** Replace a dish's add-ons with this list. Rows with an id that belongs to the dish are updated, others added, missing ones removed. */
function syncAddons(itemId: number, list: { id?: number; name: string; price_cents: number; available: boolean }[]) {
  const conn = db();
  const existing = new Set((conn.prepare("SELECT id FROM menu_addons WHERE menu_item_id = ?").all(itemId) as { id: number }[]).map((r) => r.id));
  const keep = new Set<number>();
  list.forEach((a, sort) => {
    if (a.id && existing.has(a.id)) {
      conn.prepare("UPDATE menu_addons SET name=?, price_cents=?, available=?, sort=? WHERE id=?").run(a.name, a.price_cents, a.available ? 1 : 0, sort, a.id);
      keep.add(a.id);
    } else {
      conn.prepare("INSERT INTO menu_addons (menu_item_id, name, price_cents, available, sort) VALUES (?,?,?,?,?)").run(itemId, a.name, a.price_cents, a.available ? 1 : 0, sort);
    }
  });
  for (const id of existing) if (!keep.has(id)) conn.prepare("DELETE FROM menu_addons WHERE id = ?").run(id);
}

export function getMenuImage(id: number): { image: Buffer; image_type: string } | undefined {
  return db().prepare("SELECT image, image_type FROM menu_items WHERE id = ? AND image IS NOT NULL").get(id) as
    | { image: Buffer; image_type: string }
    | undefined;
}

/** image: undefined = keep the current photo, null = remove it. */
export function saveMenuItem(item: {
  id?: number;
  name: string;
  description: string;
  category: string;
  price_cents: number;
  available: boolean;
  image?: { data: Buffer; type: string } | null;
  addons?: { id?: number; name: string; price_cents: number; available: boolean }[];
}): number {
  return db().transaction(() => saveMenuItemTx(item))();
}

function saveMenuItemTx(item: Parameters<typeof saveMenuItem>[0]): number {
  const conn = db();
  let id = item.id;
  if (id) {
    conn
      .prepare("UPDATE menu_items SET name=?, description=?, category=?, price_cents=?, available=? WHERE id=?")
      .run(item.name, item.description, item.category, item.price_cents, item.available ? 1 : 0, id);
  } else {
    id = Number(
      conn
        .prepare("INSERT INTO menu_items (name, description, category, price_cents, available) VALUES (?,?,?,?,?)")
        .run(item.name, item.description, item.category, item.price_cents, item.available ? 1 : 0).lastInsertRowid,
    );
  }
  if (item.image === null) {
    conn.prepare("UPDATE menu_items SET image=NULL, image_type=NULL WHERE id=?").run(id);
  } else if (item.image) {
    conn
      .prepare("UPDATE menu_items SET image=?, image_type=?, image_version=image_version+1 WHERE id=?")
      .run(item.image.data, item.image.type, id);
  }
  if (item.addons) syncAddons(id!, item.addons);
  return id!;
}

/** Menu items that sold the most in the last 30 days (paid orders), for the "Popular" badge. */
export function popularItemIds(limit = 3): number[] {
  return (
    db()
      .prepare(
        `SELECT oi.menu_item_id AS id, SUM(oi.qty) AS qty
           FROM order_items oi JOIN orders o ON o.id = oi.order_id
          WHERE o.status = 'completed' AND oi.menu_item_id IS NOT NULL AND o.created_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days')
          GROUP BY oi.menu_item_id ORDER BY qty DESC LIMIT ?`,
      )
      .all(limit) as { id: number }[]
  ).map((r) => r.id);
}

/* ---------- shop settings ---------- */

export type ShopSettings = { shop_name: string; tagline: string; accepting_orders: boolean };

export function getSettings(): ShopSettings {
  const rows = db().prepare("SELECT key, value FROM settings").all() as { key: string; value: string }[];
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    shop_name: map.shop_name || process.env.NEXT_PUBLIC_SHOP_NAME || "Aben Foodhouse",
    tagline: map.tagline ?? "Lutong bahay, made fresh every day.",
    accepting_orders: map.accepting_orders !== "0",
  };
}

export function saveSettings(s: Partial<ShopSettings>) {
  const put = db().prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
  if (s.shop_name !== undefined) put.run("shop_name", s.shop_name);
  if (s.tagline !== undefined) put.run("tagline", s.tagline);
  if (s.accepting_orders !== undefined) put.run("accepting_orders", s.accepting_orders ? "1" : "0");
}

export function setMenuAvailability(id: number, available: boolean) {
  db().prepare("UPDATE menu_items SET available=? WHERE id=?").run(available ? 1 : 0, id);
}

export function deleteMenuItem(id: number) {
  db().prepare("DELETE FROM menu_items WHERE id=?").run(id);
}

/* ---------- orders ---------- */

export function createOrder(input: {
  customer_name: string;
  phone: string;
  order_type: string;
  table_no: string;
  note: string;
  customer_id?: number | null;
  lines: { menu_item_id: number; qty: number; addon_ids?: number[] }[];
}): { token: string } {
  const conn = db();
  const tx = conn.transaction(() => {
    // Prices always come from the database, never from the customer's browser.
    const priced = input.lines.map((l) => {
      const item = conn.prepare("SELECT id, name, price_cents FROM menu_items WHERE id = ? AND available = 1").get(l.menu_item_id) as
        | { id: number; name: string; price_cents: number }
        | undefined;
      if (!item) throw new Error("An item in your order is no longer available. Please refresh the menu.");
      const addons = [...new Set(l.addon_ids ?? [])].map((aid) => {
        const a = conn.prepare("SELECT name, price_cents FROM menu_addons WHERE id = ? AND menu_item_id = ? AND available = 1").get(aid, item.id) as
          | ChosenAddon
          | undefined;
        if (!a) throw new Error(`An add-on for ${item.name} is no longer available. Please check your order.`);
        return a;
      });
      const addons_cents = addons.reduce((s, a) => s + a.price_cents, 0);
      return { ...item, qty: l.qty, addons, addons_cents };
    });
    const total = priced.reduce((s, p) => s + (p.price_cents + p.addons_cents) * p.qty, 0);
    const token = crypto.randomBytes(12).toString("base64url");
    const res = conn
      .prepare(
        "INSERT INTO orders (token, customer_name, phone, order_type, table_no, note, total_cents, customer_id) VALUES (?,?,?,?,?,?,?,?)",
      )
      .run(token, input.customer_name, input.phone, input.order_type, input.table_no, input.note, total, input.customer_id ?? null);
    const ins = conn.prepare("INSERT INTO order_items (order_id, menu_item_id, name, price_cents, qty, addons, addons_cents) VALUES (?,?,?,?,?,?,?)");
    for (const p of priced) ins.run(res.lastInsertRowid, p.id, p.name, p.price_cents, p.qty, JSON.stringify(p.addons), p.addons_cents);
    return { token };
  });
  return tx();
}

function attachItems(orders: Order[]): OrderWithItems[] {
  if (orders.length === 0) return [];
  const ids = orders.map((o) => o.id);
  const lines = db()
    .prepare(`SELECT order_id, name, price_cents, qty, addons, addons_cents FROM order_items WHERE order_id IN (${ids.map(() => "?").join(",")}) ORDER BY id`)
    .all(...ids) as (Omit<OrderLine, "addons"> & { addons: string })[];
  const parsed: OrderLine[] = lines.map((l) => ({ ...l, addons: safeAddons(l.addons) }));
  return orders.map((o) => ({ ...o, items: parsed.filter((l) => l.order_id === o.id) }));
}

function safeAddons(raw: string): ChosenAddon[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function getOrderByToken(token: string): OrderWithItems | undefined {
  const o = db().prepare("SELECT * FROM orders WHERE token = ?").get(token) as Order | undefined;
  return o ? attachItems([o])[0] : undefined;
}

export function listOrders(view: "open" | "today" | "all" | "done"): OrderWithItems[] {
  let sql = "SELECT orders.*, c.username AS discord_username FROM orders LEFT JOIN customers c ON c.id = orders.customer_id";
  if (view === "open") sql += " WHERE orders.status IN ('new','preparing','ready') ORDER BY orders.created_at ASC";
  else if (view === "today")
    sql += ` WHERE date(orders.created_at, '${OFFSET}') = date('now', '${OFFSET}') ORDER BY orders.created_at DESC`;
  else if (view === "done") sql += " WHERE orders.status IN ('completed','cancelled') ORDER BY orders.created_at DESC LIMIT 100";
  else sql += " ORDER BY orders.created_at DESC LIMIT 200";
  return attachItems(db().prepare(sql).all() as Order[]);
}

export function todaySummary(): { cash_cents: number; paid: number; open: number } {
  return db()
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN status='completed' THEN total_cents END),0) AS cash_cents,
              COALESCE(SUM(status='completed'),0) AS paid,
              COALESCE(SUM(status IN ('new','preparing','ready')),0) AS open
         FROM orders WHERE date(created_at, '${OFFSET}') = date('now', '${OFFSET}')`,
    )
    .get() as { cash_cents: number; paid: number; open: number };
}

export function setOrderStatus(id: number, status: OrderStatus) {
  db()
    .prepare(
      "UPDATE orders SET status = ?, completed_at = CASE WHEN ? = 'completed' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE NULL END WHERE id = ?",
    )
    .run(status, status, id);
}

/* ---------- reports ---------- */

export type Period = "day" | "week" | "month";

export type ReportRow = {
  period: string; // YYYY-MM-DD for day, Monday's date for week, YYYY-MM for month
  orders: number;
  cash_cents: number; // paid & done orders: the cash to settle
  open_cents: number; // orders not yet paid
  cancelled: number;
};

function periodExpr(p: Period): string {
  const local = `datetime(created_at, '${OFFSET}')`;
  if (p === "day") return `date(${local})`;
  if (p === "week") return `date(${local}, 'weekday 0', '-6 days')`; // Monday of that week
  return `strftime('%Y-%m', ${local})`;
}

export function salesReport(p: Period, limit = 400): ReportRow[] {
  const expr = periodExpr(p);
  return db()
    .prepare(
      `SELECT ${expr} AS period,
              SUM(status = 'completed') AS orders,
              COALESCE(SUM(CASE WHEN status = 'completed' THEN total_cents END), 0) AS cash_cents,
              COALESCE(SUM(CASE WHEN status IN ('new','preparing','ready') THEN total_cents END), 0) AS open_cents,
              SUM(status = 'cancelled') AS cancelled
         FROM orders
        GROUP BY period
        ORDER BY period DESC
        LIMIT ?`,
    )
    .all(limit) as ReportRow[];
}

export function currentPeriodKeys(): { day: string; week: string; month: string } {
  return db()
    .prepare(
      `SELECT date('now','${OFFSET}') AS day,
              date('now','${OFFSET}','weekday 0','-6 days') AS week,
              strftime('%Y-%m', 'now','${OFFSET}') AS month`,
    )
    .get() as { day: string; week: string; month: string };
}

/** The keys of the n periods ending at `current`, newest first (days, Mondays or YYYY-MM). */
export function periodKeysBack(p: Period, current: string, n: number): string[] {
  const keys: string[] = [];
  if (p === "month") {
    let [y, m] = current.split("-").map(Number);
    for (let i = 0; i < n; i++) {
      keys.push(`${y}-${String(m).padStart(2, "0")}`);
      m -= 1;
      if (m === 0) {
        m = 12;
        y -= 1;
      }
    }
    return keys;
  }
  const step = p === "day" ? 1 : 7;
  const d = new Date(`${current}T00:00:00Z`);
  for (let i = 0; i < n; i++) {
    keys.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() - step);
  }
  return keys;
}

/** First and last local date covered by a period key. */
export function periodRange(p: Period, key: string): { from: string; to: string } {
  if (p === "day") return { from: key, to: key };
  if (p === "week") {
    const d = new Date(`${key}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 6);
    return { from: key, to: d.toISOString().slice(0, 10) };
  }
  const [y, m] = key.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${key}-01`, to: `${key}-${String(last).padStart(2, "0")}` };
}

export function exportOrdersCsvRows(from: string, to: string) {
  // from/to are local dates YYYY-MM-DD, inclusive
  return db()
    .prepare(
      `SELECT o.id, datetime(o.created_at, '${OFFSET}') AS local_time, o.customer_name, o.phone, o.order_type, o.table_no, o.status, o.total_cents,
              (SELECT group_concat(qty || ' x ' || name ||
                        CASE WHEN addons_cents > 0 OR addons <> '[]'
                             THEN ' (+ ' || (SELECT group_concat(json_extract(j.value, '$.name'), ', ') FROM json_each(order_items.addons) j) || ')'
                             ELSE '' END, '; ')
                 FROM order_items WHERE order_id = o.id) AS items
         FROM orders o
        WHERE date(o.created_at, '${OFFSET}') BETWEEN ? AND ?
        ORDER BY o.created_at`,
    )
    .all(from, to) as {
    id: number;
    local_time: string;
    customer_name: string;
    phone: string;
    order_type: string;
    table_no: string;
    status: string;
    total_cents: number;
    items: string;
  }[];
}

export function topItems(p: Period, periodKey: string) {
  return db()
    .prepare(
      `SELECT oi.name, SUM(oi.qty) AS qty, SUM(oi.qty * (oi.price_cents + oi.addons_cents)) AS sales_cents
         FROM order_items oi JOIN orders o ON o.id = oi.order_id
        WHERE o.status = 'completed' AND ${periodExpr(p).replaceAll("created_at", "o.created_at")} = ?
        GROUP BY oi.name ORDER BY qty DESC LIMIT 10`,
    )
    .all(periodKey) as { name: string; qty: number; sales_cents: number }[];
}

/** How many of each add-on were sold on paid orders in a period. */
export function topAddons(p: Period, periodKey: string) {
  return db()
    .prepare(
      `SELECT json_extract(j.value, '$.name') AS addon_name, SUM(oi.qty) AS qty, SUM(oi.qty * json_extract(j.value, '$.price_cents')) AS sales_cents
         FROM order_items oi JOIN orders o ON o.id = oi.order_id, json_each(oi.addons) j
        WHERE o.status = 'completed' AND ${periodExpr(p).replaceAll("created_at", "o.created_at")} = ?
        GROUP BY addon_name ORDER BY qty DESC, addon_name LIMIT 8`,
    )
    .all(periodKey) as { addon_name: string; qty: number; sales_cents: number }[];
}

/* ---------- customers (Discord sign-in) ---------- */

export type Customer = { id: number; discord_id: string; username: string; display_name: string; avatar: string | null };

export function upsertDiscordCustomer(u: { discord_id: string; username: string; display_name: string; avatar: string | null }): Customer {
  db()
    .prepare(
      `INSERT INTO customers (discord_id, username, display_name, avatar) VALUES (?,?,?,?)
       ON CONFLICT(discord_id) DO UPDATE SET username = excluded.username, display_name = excluded.display_name,
         avatar = excluded.avatar, last_login_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
    )
    .run(u.discord_id, u.username, u.display_name, u.avatar);
  return db().prepare("SELECT id, discord_id, username, display_name, avatar FROM customers WHERE discord_id = ?").get(u.discord_id) as Customer;
}

export function getCustomer(id: number): Customer | undefined {
  return db().prepare("SELECT id, discord_id, username, display_name, avatar FROM customers WHERE id = ?").get(id) as Customer | undefined;
}

export function listCustomerOrders(customerId: number): OrderWithItems[] {
  return attachItems(db().prepare("SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 50").all(customerId) as Order[]);
}

/* ---------- payment QR (paid by the customer outside the app, confirmed by the owner) ---------- */

export type PaymentInfo = { note: string; qr_version: number };

export function getPaymentInfo(): PaymentInfo {
  const note = (db().prepare("SELECT value FROM settings WHERE key = 'payment_note'").get() as { value: string } | undefined)?.value ?? "";
  const qr = db().prepare("SELECT version FROM shop_assets WHERE key = 'payment_qr'").get() as { version: number } | undefined;
  return { note, qr_version: qr?.version ?? 0 };
}

export function getPaymentQr(): { data: Buffer; type: string } | undefined {
  return db().prepare("SELECT data, type FROM shop_assets WHERE key = 'payment_qr'").get() as { data: Buffer; type: string } | undefined;
}

/** qr: undefined = keep the current picture, null = remove it. */
export function savePayment(p: { note: string; qr?: { data: Buffer; type: string } | null }) {
  const conn = db();
  conn.transaction(() => {
    conn.prepare("INSERT INTO settings (key, value) VALUES ('payment_note', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(p.note);
    if (p.qr === null) conn.prepare("DELETE FROM shop_assets WHERE key = 'payment_qr'").run();
    else if (p.qr)
      conn
        .prepare(
          `INSERT INTO shop_assets (key, data, type, version) VALUES ('payment_qr', ?, ?, 1)
           ON CONFLICT(key) DO UPDATE SET data = excluded.data, type = excluded.type, version = shop_assets.version + 1`,
        )
        .run(p.qr.data, p.qr.type);
  })();
}

/** An order with what's needed to send its invoice: the items and the customer's Discord id, if signed in. */
export function getOrderForInvoice(id: number): (OrderWithItems & { discord_id: string | null }) | undefined {
  const o = db()
    .prepare("SELECT orders.*, c.username AS discord_username, c.discord_id FROM orders LEFT JOIN customers c ON c.id = orders.customer_id WHERE orders.id = ?")
    .get(id) as (Order & { discord_id: string | null }) | undefined;
  return o ? { ...attachItems([o])[0], discord_id: o.discord_id } : undefined;
}

export function markInvoiceSent(id: number) {
  db().prepare("UPDATE orders SET invoice_sent_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").run(id);
}
