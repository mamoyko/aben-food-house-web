import LoginForm from "./LoginForm";
import { SHOP_NAME } from "@/lib/shop";

export const metadata = { title: `Owner sign-in · ${SHOP_NAME}` };

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-bold">{SHOP_NAME} owner</h1>
      <LoginForm />
    </main>
  );
}
