import Link from "next/link";
import { SearchX } from "lucide-react";

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-sm flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="grid size-16 place-items-center rounded-full bg-clay-50 text-clay-600">
        <SearchX className="size-8" />
      </div>
      <h1 className="text-2xl font-extrabold">We couldn&apos;t find that page</h1>
      <p className="text-sm text-ink-soft">The link may be old or mistyped.</p>
      <Link href="/order" className="btn-primary mt-2">
        Go to the menu
      </Link>
    </main>
  );
}
