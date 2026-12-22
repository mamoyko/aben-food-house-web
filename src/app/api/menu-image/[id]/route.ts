import { connection } from "next/server";
import { getMenuImage } from "@/lib/data";

export async function GET(_req: Request, ctx: RouteContext<"/api/menu-image/[id]">) {
  await connection();
  const { id } = await ctx.params;
  const img = getMenuImage(Number(id));
  if (!img) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(img.image), {
    headers: {
      "Content-Type": img.image_type,
      // The URL carries ?v=<version>, so a new photo gets a new URL.
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
