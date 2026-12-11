"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function BoothTabs({ spaceId, count }: { spaceId: string; count: number }) {
  const path = usePathname();
  const base = `/s/${spaceId}/booth`;
  const tabs = [
    { href: base, label: "📸 Take strips" },
    { href: `${base}/collection`, label: `🗂️ Collection${count ? ` (${count})` : ""}` },
  ];
  return (
    <nav className="mb-4 flex gap-2" aria-label="Booth">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={`rounded-full px-4 py-2 text-sm font-bold transition ${path === t.href ? "bg-ink text-white" : "bg-white/80 text-ink-soft hover:text-ink"}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
