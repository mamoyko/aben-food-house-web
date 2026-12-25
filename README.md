# Aben Foodhouse – simple online ordering

A small Next.js app for one foodhouse, built mobile-first.

- **Customers** scan the QR code and get the menu on their phone: dish photos, search, category tabs and a "Popular" badge on best sellers. They tap + to fill a cart (kept on the phone if they leave), pick add-ons like extra rice or egg where the dish has them, choose dine in or pick up, and pay **cash** when served. They can order as guests or sign in with Discord to keep a **My orders** list ([DISCORD.md](DISCORD.md) has the setup). Their order page tracks it live: Received → Cooking → Ready → Paid.
- **Owner** signs in with one password and can:
  - run the kitchen from an orders board (New / Cooking / Ready) that refreshes every few seconds, with an optional chime, "x min ago" timers and a confirm step before cancelling (`/owner`)
  - add, edit and delete dishes with photos and add-ons (name and price, each can be marked sold out), and switch a dish to sold out with one tap (`/owner/menu`)
  - pause and reopen online orders from the top bar
  - see cash per day, week (Mon–Sun) and month with a chart, change vs the period before, average order, best sellers, add-ons sold, and download orders as a CSV file (`/owner/reports`)
  - print or download a QR poster (`/owner/qr`), change the shop name and tagline, and upload a payment QR (GCash, Maya or bank) with a note (`/owner/settings`)
  - send an order's invoice and the payment QR to a customer who signed in with Discord, as a Discord message (needs a Discord bot, see [DISCORD.md](DISCORD.md))

Animations use Motion and turn into simple fades for people whose phones ask for less motion.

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
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | Optional. Turn on "Sign in with Discord" for customers. See [DISCORD.md](DISCORD.md). |
| `DISCORD_BOT_TOKEN`, `DISCORD_SERVER_INVITE` | Optional. Send invoices and the payment QR by Discord message. See [DISCORD.md](DISCORD.md). |
| `DB_PATH` | Where the SQLite file lives (default `./data/foodhouse.db`, or the Railway volume when one is attached). |
| `NEXT_PUBLIC_SHOP_NAME` | Starting shop name and browser tab title (read at build time). The owner can change the name and tagline any time under **Shop**. |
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

`tests/e2e_discord.py` checks Discord sign-in and the payment QR against a stand-in for Discord, and `tests/e2e_bot.py` checks Discord invoices (start commands in the files). `tests/e2e.py` drives a running production build over HTTP: sign-in, shop settings, dish photos, sold out, QR decode, ordering, price tampering, pausing orders, status changes, the CSV download and report totals across day, week and month edges in Manila time. Run `npm run build`, start the app with `OWNER_PASSWORD=test123 DB_PATH=/tmp/fh-test/test.db PORT=3100 npm start`, then run `DB=/tmp/fh-test/test.db python3 tests/e2e.py` (the QR check needs `npm i jsqr pngjs` where `qrdecode.js` can find them).
