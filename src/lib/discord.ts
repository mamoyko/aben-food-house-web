import "server-only";
import { publicUrl } from "./publicUrl";

// Discord sign-in (OAuth2). Turned on when both DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET are set.
// DISCORD_API_BASE / DISCORD_AUTHORIZE_URL only exist so tests can point at a fake Discord.
const API = () => process.env.DISCORD_API_BASE || "https://discord.com/api";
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
