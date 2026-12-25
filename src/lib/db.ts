import "server-only";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

// One small SQLite file holds everything: menu, orders and order lines.
// Change the location with DB_PATH. On Railway, an attached volume is used automatically.
const DB_PATH =
  process.env.DB_PATH ||
  (process.env.RAILWAY_VOLUME_MOUNT_PATH
    ? path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH, "foodhouse.db")
    : path.join(process.cwd(), "data", "foodhouse.db"));

if (process.env.RAILWAY_ENVIRONMENT && !process.env.RAILWAY_VOLUME_MOUNT_PATH && !process.env.DB_PATH) {
  console.warn("[foodhouse] No Railway volume attached: orders will be lost on the next deploy.");
}

declare global {
  var __foodhouseDb: Database.Database | undefined;
}

function open(): Database.Database {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Others',
      price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
      available INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      order_type TEXT NOT NULL DEFAULT 'dine-in',
      table_no TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'new',
      payment_method TEXT NOT NULL DEFAULT 'cash',
      total_cents INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      completed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      menu_item_id INTEGER,
      name TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      qty INTEGER NOT NULL CHECK (qty > 0)
    );
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  // Columns added after the first release: add them to older databases too.
  const cols = (db.prepare("PRAGMA table_info(menu_items)").all() as { name: string }[]).map((c) => c.name);
  if (!cols.includes("image")) db.exec("ALTER TABLE menu_items ADD COLUMN image BLOB");
  if (!cols.includes("image_type")) db.exec("ALTER TABLE menu_items ADD COLUMN image_type TEXT");
  if (!cols.includes("image_version")) db.exec("ALTER TABLE menu_items ADD COLUMN image_version INTEGER NOT NULL DEFAULT 0");

  // Add-ons (extra rice, egg, extra sauce…) for each dish.
  db.exec(`
    CREATE TABLE IF NOT EXISTS menu_addons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      menu_item_id INTEGER NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
      available INTEGER NOT NULL DEFAULT 1,
      sort INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_menu_addons_item ON menu_addons(menu_item_id);
  `);
  // Each order line keeps a copy of the add-ons chosen, so old orders stay right if the menu changes.
  const oiCols = (db.prepare("PRAGMA table_info(order_items)").all() as { name: string }[]).map((c) => c.name);
  if (!oiCols.includes("addons")) db.exec("ALTER TABLE order_items ADD COLUMN addons TEXT NOT NULL DEFAULT '[]'");
  if (!oiCols.includes("addons_cents")) db.exec("ALTER TABLE order_items ADD COLUMN addons_cents INTEGER NOT NULL DEFAULT 0");

  // Customers who sign in with Discord. Guests have no row here.
  db.exec(`
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      discord_id TEXT NOT NULL UNIQUE,
      username TEXT NOT NULL,
      display_name TEXT NOT NULL DEFAULT '',
      avatar TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      last_login_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `);
  const oCols = (db.prepare("PRAGMA table_info(orders)").all() as { name: string }[]).map((c) => c.name);
  if (!oCols.includes("customer_id")) db.exec("ALTER TABLE orders ADD COLUMN customer_id INTEGER REFERENCES customers(id)");
  db.exec("CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id)");

  // Pictures the owner uploads for the shop, such as the payment QR code.
  db.exec(`
    CREATE TABLE IF NOT EXISTS shop_assets (
      key TEXT PRIMARY KEY,
      data BLOB NOT NULL,
      type TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1
    );
  `);
  if (!oCols.includes("invoice_sent_at")) db.exec("ALTER TABLE orders ADD COLUMN invoice_sent_at TEXT");
  return db;
}

export function db(): Database.Database {
  if (!globalThis.__foodhouseDb) globalThis.__foodhouseDb = open();
  return globalThis.__foodhouseDb;
}
