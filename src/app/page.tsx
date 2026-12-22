import Link from "next/link";
import { SHOP_NAME } from "@/lib/shop";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
      <div className="text-5xl">🍲</div>
      <h1 className="text-3xl font-bold">{SHOP_NAME}</h1>
      <p className="text-stone-600">Order from your phone. Pay cash when your food is served.</p>
      <Link href="/order" className="btn-primary w-full py-3 text-lg">
        See the menu & order
      </Link>
      <Link href="/owner" className="text-sm text-stone-500 underline">
        Owner sign-in
      </Link>
    </main>
  );
}
