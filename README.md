# Aben Foodhouse – simple online ordering

A small Next.js app for one foodhouse:

- **Customers** scan a QR code, see the menu on their phone, place an order (dine in or pick up) and pay **cash**. They get a status page that updates by itself (New → Preparing → Ready → Paid & done).
- **Owner** signs in with one password and can:
  - add, edit, delete items and mark them sold out (`/owner/menu`)
  - see incoming orders, refreshed every 10 seconds, and move them along; “Cash received” marks an order paid (`/owner`)
  - print or download the QR code that opens the ordering page (`/owner/qr`)
  - see cash sales per day, per week (Mon–Sun) and per month, with orders still open, cancelled orders and best sellers (`/owner/reports`)

Times and reports use Philippine time; money is shown in pesos.

## Run it

Needs Node.js 20.9 or newer.

```bash
npm install
cp .env.example .env.local   # then set OWNER_PASSWORD
npm run dev                  # http://localhost:3000
```

For real use:

```bash
npm run build
OWNER_PASSWORD='your-password' PUBLIC_URL='https://your-address' npm start
```

Customer page: `/order` · Owner: `/owner`. On your own computer the password is `changeme` if `OWNER_PASSWORD` is not set; on a live address sign-in stays locked until you set it.

## Put it online

See **[RAILWAY.md](RAILWAY.md)** for step-by-step hosting on Railway with a saved disk for the database.

## Settings (environment variables)

| Name | What it does |
| --- | --- |
| `OWNER_PASSWORD` | Owner sign-in password. Changing it signs every device out. |
| `SESSION_SECRET` | Optional extra secret for the sign-in cookie. |
| `PUBLIC_URL` | The app's public address. Used in the QR code, and turns on secure cookies when it starts with `https://`. On Railway the generated domain is used if this is empty. |
| `DB_PATH` | Where the SQLite file lives (default `./data/foodhouse.db`, or the Railway volume when one is attached). |
| `NEXT_PUBLIC_SHOP_NAME` | Name shown on pages (read at build time). |
| `TZ_OFFSET_HOURS` | Report time zone offset, default `8` (Manila). |

## Storage

Everything is in one **SQLite** file through `better-sqlite3`: no database server, nothing to pay for, and the file can be backed up by copying it (`data/foodhouse.db`, plus the `-wal` file while the app runs).

Because it is a file, host the app somewhere with a **persistent disk** (this project is set up for Railway with a volume): a small VPS, Railway or Render with a volume, Fly.io with a volume, or a PC in the shop. Serverless hosts such as Vercel or Netlify wipe local files, so there you would switch to a hosted SQLite (Turso) or Postgres (Supabase, Neon). The queries are plain SQL in `src/lib/data.ts`, so that swap stays small.

## Where things are

- `src/lib/db.ts` – opens the SQLite file and creates the tables
- `src/lib/data.ts` – menu, order and report queries
- `src/lib/auth.ts` – owner password and sign-in cookie
- `src/app/actions.ts` – form actions (place order, save menu, change status, sign in/out)
- `src/app/order` – customer menu, cart and order status page
- `src/app/owner` – owner sign-in, orders, menu, QR and reports

## Tests

`tests/e2e.py` drives the running app over HTTP (sign-in, menu, QR decode, ordering, status changes and report totals across day, week and month edges in Manila time). Start the app with `OWNER_PASSWORD=test123 DB_PATH=/tmp/fh-test/test.db PORT=3100 npm start`, then in another folder with `npm i jsqr pngjs` run `python3 tests/e2e.py` (it expects `qrdecode.js` next to it).
