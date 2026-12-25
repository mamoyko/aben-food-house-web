# Turn on "Sign in with Discord"

Customers can always order as guests. Discord sign-in is optional: when it's on, signed-in customers get their name filled in and a **My orders** page with their past orders, and the owner's orders board shows their Discord name.

The button only appears once both Discord settings below are set, so nothing changes until you finish these steps.

## 1. Make a Discord application (about 5 minutes)

1. Open the Discord Developer Portal at discord.com/developers/applications and sign in.
2. Press **New Application**, name it (for example "Aben Foodhouse") and create it. The name and icon are what customers see on Discord's approval screen.
3. Open **OAuth2** in the left menu.
4. Copy the **Client ID**.
5. Press **Reset Secret** and copy the **Client Secret**. Keep it private: don't paste it in chats, screenshots or the code. If it leaks, press Reset Secret again and update Railway.
6. Under **Redirects**, press **Add Redirect** and enter your app's address followed by `/auth/discord/callback`, for example:
   - `https://your-app.up.railway.app/auth/discord/callback`
   - and, if you also run it on your computer, `http://localhost:3000/auth/discord/callback`
7. Press **Save Changes**.

The redirect must match exactly (https, no trailing slash). If you later add your own domain and set `PUBLIC_URL`, add a redirect for that domain too.

## 2. Add the settings on Railway

Open your service → **Variables** and add:

| Name | Value |
| --- | --- |
| `DISCORD_CLIENT_ID` | the Client ID from step 4 |
| `DISCORD_CLIENT_SECRET` | the Client Secret from step 5 |
| `SESSION_SECRET` | any long random text (recommended). Without it, changing the owner password also signs customers out. |

Railway redeploys after you save. Then open `/order` on your phone: a **Sign in with Discord** button shows at the top.

## What is stored

Only Discord's basic profile (the `identify` permission): the Discord user id, username, display name and avatar. No email, no friends list, no servers, and no Discord token is kept after sign-in.

## If sign-in doesn't work

- **"Discord sign-in didn't work"**: the redirect in step 6 doesn't match the address the app runs on, or the secret was copied wrong. The Railway deploy log shows a line starting with `[foodhouse] Discord sign-in failed`.
- **No button on the menu**: one of the two Discord variables is missing.
- Customers can always tap **Order as a guest**, so orders keep coming in either way.
