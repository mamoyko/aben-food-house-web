import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cookieOptions, safeEqual, sign } from "./auth";
import { getCustomer, type Customer } from "./data";

// Customers can order as guests, or sign in with Discord to keep their order history.
const COOKIE = "customer_session";
const MAX_AGE = 60 * 60 * 24 * 90; // 90 days

export async function startCustomerSession(customerId: number) {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  const value = `${customerId}.${exp}`;
  (await cookies()).set(COOKIE, `${value}.${sign(`customer:${value}`)}`, cookieOptions(MAX_AGE));
}

export async function endCustomerSession() {
  (await cookies()).delete(COOKIE);
}

/** The signed-in customer, or null for guests. */
export async function currentCustomer(): Promise<Customer | null> {
  await connection();
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [id, exp, sig] = raw.split(".");
  if (!id || !exp || !sig || !safeEqual(sig, sign(`customer:${id}.${exp}`))) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  return getCustomer(Number(id)) ?? null;
}

export function avatarUrl(c: Pick<Customer, "discord_id" | "avatar">): string | null {
  return c.avatar ? `https://cdn.discordapp.com/avatars/${c.discord_id}/${c.avatar}.png?size=64` : null;
}
