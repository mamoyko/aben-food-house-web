import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";

// Simple owner sign-in: one password set in OWNER_PASSWORD.
const COOKIE = "owner_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function password(): string {
  return process.env.OWNER_PASSWORD || "changeme";
}

function secret(): string {
  // Changing OWNER_PASSWORD signs every device out.
  return process.env.SESSION_SECRET || `aben-foodhouse:${password()}`;
}

function sign(value: string): string {
  return crypto.createHmac("sha256", secret()).update(value).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

export function checkPassword(input: string): boolean {
  return safeEqual(sign(input), sign(password()));
}

export async function startSession() {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  (await cookies()).set(COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true,
    sameSite: "lax",
    // Secure cookies need https, so only turn them on when the app has an https address.
    secure: (process.env.PUBLIC_URL ?? "").startsWith("https://"),
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function isOwner(): Promise<boolean> {
  await connection(); // the expiry check reads the clock, so this must run per request
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return false;
  const [exp, sig] = raw.split(".");
  if (!exp || !sig || !safeEqual(sig, sign(exp))) return false;
  return Number(exp) > Date.now() / 1000;
}

export async function requireOwner() {
  if (!(await isOwner())) redirect("/owner/login");
}
