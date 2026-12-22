import "server-only";
import crypto from "node:crypto";
import { db } from "./db";
import type { OrderStatus } from "./format";

export type MenuItem = {
  id: number;
  name: string;
  description: string;
  category: string;
  price_cents: number;
  available: number;
  image_version: number; // 0 = no photo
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
};

export type OrderLine = { order_id: number; name: string; price_cents: number; qty: number };
export type OrderWithItems = Order & { items: OrderLine[] };

// Manila has no daylight saving, so a fixed offset is exact. Override with TZ_OFFSET_HOURS.
const OFFSET = `${Number(process.env.TZ_OFFSET_HOURS ?? 8) >= 0 ? "+" : ""}${Number(process.env.TZ_OFFSET_HOURS ?? 8)} hours`;

/* ---------- menu ---------- */

export function listMenu(onlyAvailable = false): MenuItem[] {
  const where = onlyAvailable ? "WHERE available = 1" : "";
  return db()
    .prepare(`SELECT ${MENU_COLS} FROM menu_items ${where} ORDER BY category, name`)
    .all() as MenuItem[];
}

export function getMenuItem(id: number): MenuItem | undefined {
  return db().prepare(`SELECT ${MENU_COLS} FROM menu_items WHERE id = ?`).get(id) as MenuItem | undefined;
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
}): number {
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
  return id;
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
  lines: { menu_item_id: number; qty: number }[];
}): { token: string } {
  const conn = db();
  const tx = conn.transaction(() => {
    // Prices always come from the database, never from the customer's browser.
    const priced = input.lines.map((l) => {
      const item = conn.prepare("SELECT id, name, price_cents FROM menu_items WHERE id = ? AND available = 1").get(l.menu_item_id) as
        | { id: number; name: string; price_cents: number }
        | undefined;
      if (!item) throw new Error("An item in your order is no longer available. Please refresh the menu.");
      return { ...item, qty: l.qty };
    });
    const total = priced.reduce((s, p) => s + p.price_cents * p.qty, 0);
    const token = crypto.randomBytes(12).toString("base64url");
    const res = conn
      .prepare(
        "INSERT INTO orders (token, customer_name, phone, order_type, table_no, note, total_cents) VALUES (?,?,?,?,?,?,?)",
      )
      .run(token, input.customer_name, input.phone, input.order_type, input.table_no, input.note, total);
    const ins = conn.prepare("INSERT INTO order_items (order_id, menu_item_id, name, price_cents, qty) VALUES (?,?,?,?,?)");
    for (const p of priced) ins.run(res.lastInsertRowid, p.id, p.name, p.price_cents, p.qty);
    return { token };
  });
  return tx();
}

function attachItems(orders: Order[]): OrderWithItems[] {
  if (orders.length === 0) return [];
  const ids = orders.map((o) => o.id);
  const lines = db()
    .prepare(`SELECT order_id, name, price_cents, qty FROM order_items WHERE order_id IN (${ids.map(() => "?").join(",")}) ORDER BY id`)
    .all(...ids) as OrderLine[];
  return orders.map((o) => ({ ...o, items: lines.filter((l) => l.order_id === o.id) }));
}

export function getOrderByToken(token: string): OrderWithItems | undefined {
  const o = db().prepare("SELECT * FROM orders WHERE token = ?").get(token) as Order | undefined;
  return o ? attachItems([o])[0] : undefined;
}

export function listOrders(view: "open" | "today" | "all" | "done"): OrderWithItems[] {
  let sql = "SELECT * FROM orders";
  if (view === "open") sql += " WHERE status IN ('new','preparing','ready') ORDER BY created_at ASC";
  else if (view === "today")
    sql += ` WHERE date(created_at, '${OFFSET}') = date('now', '${OFFSET}') ORDER BY created_at DESC`;
  else if (view === "done") sql += " WHERE status IN ('completed','cancelled') ORDER BY created_at DESC LIMIT 100";
  else sql += " ORDER BY created_at DESC LIMIT 200";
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
              (SELECT group_concat(qty || ' x ' || name, '; ') FROM order_items WHERE order_id = o.id) AS items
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
      `SELECT oi.name, SUM(oi.qty) AS qty, SUM(oi.qty * oi.price_cents) AS sales_cents
         FROM order_items oi JOIN orders o ON o.id = oi.order_id
        WHERE o.status = 'completed' AND ${periodExpr(p).replaceAll("created_at", "o.created_at")} = ?
        GROUP BY oi.name ORDER BY qty DESC LIMIT 10`,
    )
    .all(periodKey) as { name: string; qty: number; sales_cents: number }[];
}
