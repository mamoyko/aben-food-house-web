import "server-only";
import { publicUrl } from "./publicUrl";

// Discord sign-in (OAuth2). Turned on when both DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET are set.
// DISCORD_API_BASE / DISCORD_AUTHORIZE_URL only exist so tests can point at a fake Discord.
const API = () => process.env.DISCORD_API_BASE || "https://discord.com/api/v10";
const AUTHORIZE = () => process.env.DISCORD_AUTHORIZE_URL || "https://discord.com/oauth2/authorize";

export function discordEnabled(): boolean {
  return !!(process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET);
}

/** Must match a Redirect in the Discord app's OAuth2 settings exactly. */
export function redirectUri(req: Request): string {
  const base = publicUrl() ?? new URL(req.url).origin;
  return `${base}/auth/discord/callback`;
}

export function authorizeUrl(req: Request, state: string): string {
  const u = new URL(AUTHORIZE());
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", process.env.DISCORD_CLIENT_ID!);
  u.searchParams.set("scope", "identify");
  u.searchParams.set("redirect_uri", redirectUri(req));
  u.searchParams.set("state", state);
  return u.toString();
}

export async function discordUserFromCode(req: Request, code: string) {
  const tokenRes = await fetch(`${API()}/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.DISCORD_CLIENT_ID!,
      client_secret: process.env.DISCORD_CLIENT_SECRET!,
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri(req),
    }),
    cache: "no-store",
  });
  if (!tokenRes.ok) throw new Error(`Discord token exchange failed (${tokenRes.status})`);
  const token = (await tokenRes.json()) as { access_token?: string; token_type?: string };
  if (!token.access_token) throw new Error("Discord sent no access token");
  const meRes = await fetch(`${API()}/users/@me`, { headers: { Authorization: `Bearer ${token.access_token}` }, cache: "no-store" });
  if (!meRes.ok) throw new Error(`Discord user lookup failed (${meRes.status})`);
  const me = (await meRes.json()) as { id?: string; username?: string; global_name?: string | null; avatar?: string | null };
  if (!me.id || !/^\d{5,25}$/.test(me.id) || !me.username) throw new Error("Discord sent an unexpected profile");
  return {
    discord_id: me.id,
    username: String(me.username).slice(0, 40),
    display_name: String(me.global_name || me.username).slice(0, 60),
    avatar: me.avatar && /^[a-z0-9_]{1,64}$/i.test(me.avatar) ? me.avatar : null,
  };
}

/** Only return to a page of this app, never to another site. */
export function safeReturn(v: string | null | undefined): string {
  return v && /^\/order(\/[A-Za-z0-9_-]+)?(\?[A-Za-z0-9=&_-]*)?$/.test(v) ? v : "/order";
}

/** An address on this app, with a note in the query for the page to show. */
export function backTo(path: string, req: Request, signin: string): string {
  const u = new URL(path, publicUrl() ?? req.url);
  u.searchParams.set("signin", signin);
  return u.toString();
}

/* ---------- invoices by Discord DM (needs a bot) ---------- */

export function discordBotEnabled(): boolean {
  return !!process.env.DISCORD_BOT_TOKEN;
}

export type DmResult = { ok: true } | { ok: false; error: string };

/**
 * Sends a direct message from the shop's Discord bot. Discord only delivers it when the customer
 * shares a server with the bot and allows direct messages from that server's members.
 */
export async function sendDiscordDm(
  discordUserId: string,
  message: { content: string; embed: Record<string, unknown>; file?: { name: string; data: Buffer; type: string } },
): Promise<DmResult> {
  const auth = { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}` };
  try {
    const ch = await fetch(`${API()}/users/@me/channels`, {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({ recipient_id: discordUserId }),
      cache: "no-store",
    });
    if (ch.status === 401) return { ok: false, error: "Discord didn't accept the bot token. Check DISCORD_BOT_TOKEN on Railway." };
    if (!ch.ok) return { ok: false, error: `Discord couldn't open a chat with this customer (${ch.status}).` };
    const { id: channelId } = (await ch.json()) as { id?: string };
    if (!channelId) return { ok: false, error: "Discord couldn't open a chat with this customer." };

    const payload = { content: message.content, embeds: [message.embed], allowed_mentions: { parse: [] } };
    let res: Response;
    if (message.file) {
      const form = new FormData();
      form.append("payload_json", JSON.stringify({ ...payload, attachments: [{ id: 0, filename: message.file.name }] }));
      form.append("files[0]", new Blob([new Uint8Array(message.file.data)], { type: message.file.type }), message.file.name);
      res = await fetch(`${API()}/channels/${channelId}/messages`, { method: "POST", headers: auth, body: form, cache: "no-store" });
    } else {
      res = await fetch(`${API()}/channels/${channelId}/messages`, {
        method: "POST",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        cache: "no-store",
      });
    }
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => ({}))) as { code?: number };
    if (body.code === 50007)
      return {
        ok: false,
        error: "Discord won't let the bot message this customer. They need to join your Discord server and allow direct messages from its members.",
      };
    return { ok: false, error: `Discord didn't send the message (${res.status}).` };
  } catch {
    return { ok: false, error: "Couldn't reach Discord. Please try again." };
  }
}

/** Optional invite to the shop's Discord server, so customers can get invoices from the bot. */
export function serverInvite(): string | null {
  const v = process.env.DISCORD_SERVER_INVITE || "";
  return /^https:\/\/(discord\.gg|discord\.com\/invite)\/[A-Za-z0-9-]+$/.test(v) ? v : null;
}
