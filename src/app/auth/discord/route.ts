import crypto from "node:crypto";
import { cookies } from "next/headers";
import { cookieOptions } from "@/lib/auth";
import { authorizeUrl, backTo, discordEnabled, safeReturn } from "@/lib/discord";

// Step 1: send the customer to Discord to approve the sign-in.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = safeReturn(url.searchParams.get("next"));
  if (!discordEnabled()) return new Response(null, { status: 303, headers: { Location: backTo(back, req, "unavailable") } });
  const state = crypto.randomBytes(18).toString("base64url");
  const jar = await cookies();
  jar.set("discord_state", state, cookieOptions(600));
  jar.set("discord_next", back, cookieOptions(600));
  return new Response(null, { status: 303, headers: { Location: authorizeUrl(req, state) } });
}
