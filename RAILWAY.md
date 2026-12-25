# Put Aben Foodhouse online with Railway

The app keeps every menu item and order in one SQLite file. On Railway that file goes on a **volume** (a saved disk), so it survives restarts and new deploys. Without the volume, every deploy would wipe the menu and orders.

What's already set up in this folder:

- `Dockerfile`: Railway finds it and builds the app with it, no extra config needed.
- When a volume is attached, the app stores its database there by itself (`foodhouse.db` inside the volume).
- When Railway gives the app a web address, the QR code uses it by itself.
- `/api/health`: a check page Railway can use to confirm the app and database are up.
- On a live address there is no default owner password. Sign-in stays locked until you set `OWNER_PASSWORD`.

## Cost (Railway's pricing page, Dec 22, 2026)

- **Free:** $5 of usage a month, no card, 0.5 GB of volume storage. The app sleeps when nobody uses it, so the first visit after a quiet spell takes a few seconds.
- **Hobby:** $5 a month including $5 of usage, 5 GB of volume storage, no sleeping.

0.5 GB holds years of orders for one foodhouse.

## Steps (with GitHub, easiest)

1. **Put this folder in a GitHub repository.** Private is fine. Make sure `Dockerfile`, `package-lock.json` and the `src` folder are in it (the `data` folder and `node_modules` stay out, `.gitignore` handles that).
2. **Sign up at railway.com.** Signing in with GitHub is the quickest.
3. **New Project → Deploy from GitHub repo**, then pick the repository. Railway sees the Dockerfile and starts building. The first deploy works, but don't add the menu yet.
4. **Add the volume.** On the project canvas, right-click (or press ⌘K / Ctrl+K) and choose to add a volume. Connect it to the app's service and set the **mount path to `/data`**.
5. **Set variables.** Open the service → **Variables** and add:
   - `OWNER_PASSWORD`: the owner's sign-in password. Use something long.
   - `SESSION_SECRET` (optional): any long random text. Changing it signs everyone out.
6. **Give it a web address.** Service → **Settings → Networking → Generate Domain**. You get an address like `https://something.up.railway.app`.
7. **Turn on the health check (optional).** Service → **Settings → Deploy → Healthcheck Path** = `/api/health`.
8. **Keep it at one replica.** SQLite is one file, so only one copy of the app should run.
9. **Wait for the redeploy to finish** (Railway redeploys after the changes above), then open `https://<your-address>/owner/login`, sign in, add the menu, open **QR code** and print it.

Customers go to `https://<your-address>/order`, which is what the QR code opens.

## Discord sign-in (optional)

See [DISCORD.md](DISCORD.md). It needs two more variables, and a redirect address set in Discord.

## Using your own domain later

Add it in **Settings → Networking → Custom Domain**, then set the variable `PUBLIC_URL=https://your-domain` so the QR code uses it, and print the QR again. Old printed codes keep working as long as the Railway address stays attached.

## Without GitHub (Railway CLI)

From this folder, after installing the CLI (`npm i -g @railway/cli`):

```bash
railway login
railway init          # creates the project
railway up            # uploads this folder and builds it
railway volume add --mount-path /data
```

Then set `OWNER_PASSWORD` and generate the domain in the dashboard as in steps 5 and 6. (Run `railway --help` if a command differs in your CLI version.)

## Good to know

- **Backups:** services with a volume have backups in Railway (manual or scheduled). Turn on a daily backup once you have real orders.
- **Shop name:** change it any time in the owner pages under **Shop**. It is kept on the volume with the orders.
- **Deploy logs:** if you see `No Railway volume attached`, step 4 was missed and orders won't be kept.
- **Redeploys** briefly restart the app (a few seconds). Orders already saved are kept.
