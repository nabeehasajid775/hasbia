"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * The Space's tabs. Each module adds its tab here once it works end to end;
 * tabs for unbuilt modules are not shown at all (no "coming soon" placeholders).
 */
const TABS = [
  { key: "room", label: "Room", emoji: "🏡", href: "" },
  { key: "booth", label: "Booth", emoji: "📸", href: "/booth" },
  { key: "plans", label: "Plans", emoji: "🗓️", href: "/plans" },
  { key: "memories", label: "Memories", emoji: "📖", href: "/memories" },
  { key: "play", label: "Play", emoji: "🎲", href: "/play" },
  { key: "settings", label: "Settings", emoji: "⚙️", href: "/settings" },
] as const;

export function SpaceDock({ spaceId }: { spaceId: string }) {
  const path = usePathname();
  const base = `/s/${spaceId}`;
  const active = (href: string) => (href ? path.startsWith(base + href) : path === base);
  return (
    <>
      {/* Desktop: pill tabs under the header */}
      <nav className="hidden gap-1 rounded-full bg-white/80 p-1 shadow-paper sm:inline-flex" aria-label="Space sections">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={base + t.href}
            className={`rounded-full px-4 py-2 text-sm font-bold transition ${
              active(t.href) ? "bg-rose text-white shadow-[0_2px_0_var(--color-rose-deep)]" : "text-ink-soft hover:bg-paper hover:text-ink"
            }`}
          >
            <span className="mr-1.5">{t.emoji}</span>
            {t.label}
          </Link>
        ))}
      </nav>
      {/* Mobile: bottom dock */}
      <nav
        className="fixed inset-x-3 bottom-3 z-40 flex justify-around rounded-[22px] bg-white/95 p-1.5 shadow-lift backdrop-blur sm:hidden"
        style={{ paddingBottom: "max(0.375rem, env(safe-area-inset-bottom))" }}
        aria-label="Space sections"
      >
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={base + t.href}
            className={`flex flex-1 flex-col items-center rounded-2xl py-1.5 text-[11px] font-bold transition ${
              active(t.href) ? "bg-rose-soft text-rose-deep" : "text-ink-soft"
            }`}
          >
            <span className="text-xl leading-none">{t.emoji}</span>
            {t.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
