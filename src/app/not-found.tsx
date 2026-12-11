import Link from "next/link";
import { Logo } from "@/components/brand/Logo";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center px-5 py-10 text-center">
      <Logo />
      <p className="mt-12 text-6xl">🗝️</p>
      <h1 className="mt-4 font-display text-3xl font-semibold" data-testid="not-found">Nothing here for you</h1>
      <p className="mt-2 max-w-sm text-ink-soft">
        This page doesn&apos;t exist, or it belongs to a Space you&apos;re not part of. Spaces are private to their members.
      </p>
      <Link href="/spaces" className="btn btn-primary mt-6">Back to your Spaces</Link>
    </main>
  );
}
