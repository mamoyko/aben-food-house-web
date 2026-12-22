import Link from "next/link";
import { ArrowLeft, ChefHat } from "lucide-react";
import LoginForm from "./LoginForm";

export const metadata = { title: "Owner sign-in" };

export default function LoginPage() {
  return (
    <main className="relative flex flex-1 flex-col">
      <div className="banig absolute inset-x-0 top-0 h-72" />
      <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-5 py-10">
        <div className="animate-fade-up text-center text-white">
          <div className="mx-auto mb-4 grid size-16 place-items-center rounded-3xl bg-white/15 backdrop-blur">
            <ChefHat className="size-8" />
          </div>
          <h1 className="text-3xl font-extrabold">Owner sign-in</h1>
          <p className="mt-1 text-sm text-white/80">Orders, menu and sales in one place</p>
        </div>
        <LoginForm />
        <Link href="/" className="inline-flex items-center justify-center gap-1 text-xs font-medium text-ink-soft hover:text-ink">
          <ArrowLeft className="size-3.5" /> Back to the shop
        </Link>
      </div>
    </main>
  );
}
