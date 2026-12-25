import { cookies } from "next/headers";
import { safeEqual } from "@/lib/auth";
import { startCustomerSession } from "@/lib/customer";
import { upsertDiscordCustomer } from "@/lib/data";
import { backTo, discordEnabled, discordUserFromCode, safeReturn } from "@/lib/discord";

// Step 2: Discord sends the customer back here with a one-time code.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const expected = jar.get("discord_state")?.value ?? "";
  const back = safeReturn(jar.get("discord_next")?.value);
  jar.delete("discord_state");
  jar.delete("discord_next");
  const go = (why: string) => new Response(null, { status: 303, headers: { Location: backTo(back, req, why) } });
  const fail = go;

  if (!discordEnabled()) return fail("unavailable");
  if (url.searchParams.get("error")) return fail("cancelled"); // the customer pressed Cancel on Discord
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code") ?? "";
  if (!expected || !state || !safeEqual(state, expected) || !code) return fail("failed");

  try {
    const profile = await discordUserFromCode(req, code);
    const customer = upsertDiscordCustomer(profile);
    await startCustomerSession(customer.id);
  } catch (e) {
    console.error("[foodhouse] Discord sign-in failed:", (e as Error).message);
    return fail("failed");
  }
  return go("ok");
}
