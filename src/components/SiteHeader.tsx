import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "./brand/Logo";
import { UserNav } from "./UserNav";

const linkCls = "rounded-full px-3 py-2 text-ink-soft transition hover:bg-white hover:text-ink";

export function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-5 py-4 sm:px-8">
      <Logo />
      <nav className="flex items-center gap-1 text-sm font-semibold sm:gap-2">
        <Link href="/booth" className={`${linkCls} hidden sm:inline-flex`}>
          Photobooth
        </Link>
        <Suspense fallback={<span className="h-9 w-24 animate-pulse rounded-full bg-white/70" />}>
          <UserNav />
        </Suspense>
      </nav>
    </header>
  );
}
