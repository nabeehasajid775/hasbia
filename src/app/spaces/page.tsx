import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { AvatarStack } from "@/components/ui/Avatar";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { listMySpaces } from "@/lib/spaces/queries";
import { SIZES, themeOf, vibeOf } from "@/lib/spaces/meta";
import { NewSpaceCard } from "./NewSpaceCard";

export const metadata: Metadata = { title: "Your Spaces" };

export default function SpacesPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-4 sm:px-8">
        <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">Your Spaces</h1>
        <p className="mt-2 text-ink-soft">Each Space is a private little world for one circle of people.</p>
        <Suspense fallback={<SpacesSkeleton />}>
          <SpaceList />
        </Suspense>
      </main>
    </>
  );
}

async function SpaceList() {
  const user = await requireUser("/spaces");
  const spaces = await listMySpaces(await createClient(), user.id);

  if (!spaces.length) {
    return (
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_1.6fr]">
        <div className="paper-card relative overflow-hidden p-7">
          <p className="text-5xl">🏡</p>
          <h2 className="mt-4 font-display text-2xl font-semibold">No Spaces yet</h2>
          <p className="mt-2 text-ink-soft">
            Make one for your partner, your best friend, your siblings or your whole group. Then send them the invite
            link. If someone already invited you, open the link they sent.
          </p>
        </div>
        <NewSpaceCard startOpen wide={false} />
      </div>
    );
  }

  return (
    <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {spaces.map((s, i) => {
        const theme = themeOf(s.theme);
        const vibe = vibeOf(s.vibe);
        const limit = SIZES[s.size as keyof typeof SIZES]?.limit ?? 12;
        return (
          <Link
            key={s.id}
            href={`/s/${s.id}`}
            className="group relative block overflow-hidden rounded-[24px] p-5 shadow-paper transition hover:-translate-y-1 hover:shadow-lift"
            style={{ background: theme.bg, rotate: `${[-0.8, 0.6, -0.4, 0.9][i % 4]}deg` }}
          >
            <span className="tape -top-2 right-6 rotate-[4deg]" aria-hidden="true" />
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/80 text-2xl shadow-paper">{vibe.emoji}</span>
            <h2 className={`mt-4 font-display text-2xl font-semibold leading-tight ${theme.dark ? "text-[#fdf3e1]" : ""}`}>
              {s.name}
            </h2>
            <p className={`mt-1 text-sm ${theme.dark ? "text-[#d9cdea]" : "text-ink-soft"}`}>
              {vibe.label} · {s.members.length}/{limit} {s.size === "duo" ? "(duo)" : "people"}
              {s.myRole === "owner" && " · you own it"}
            </p>
            <div className="mt-5 flex items-center justify-between">
              <AvatarStack people={s.members} />
              <span className={`text-sm font-bold ${theme.dark ? "text-[#fdf3e1]" : "text-rose-deep"} transition group-hover:translate-x-1`}>
                Open →
              </span>
            </div>
          </Link>
        );
      })}
      <NewSpaceCard />
    </div>
  );
}

function SpacesSkeleton() {
  return (
    <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading your Spaces">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-[190px] animate-pulse rounded-[24px] bg-white/70" />
      ))}
    </div>
  );
}
