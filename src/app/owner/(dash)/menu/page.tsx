import { Suspense } from "react";
import { requireOwner } from "@/lib/auth";
import { listMenu } from "@/lib/data";
import MenuManager from "@/components/owner/MenuManager";

export const metadata = { title: "Menu" };

export default function MenuPage() {
  return (
    <Suspense
      fallback={
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="skeleton h-64" />
          ))}
        </div>
      }
    >
      <Menu />
    </Suspense>
  );
}

async function Menu() {
  await requireOwner();
  return <MenuManager menu={listMenu()} />;
}
