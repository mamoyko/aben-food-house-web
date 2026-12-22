import { connection } from "next/server";
import { db } from "@/lib/db";

// Used by Railway's health check: confirms the app is up and the database file opens.
export async function GET() {
  await connection();
  db().prepare("SELECT 1").get();
  return Response.json({ ok: true });
}
