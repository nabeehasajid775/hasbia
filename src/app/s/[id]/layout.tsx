import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/brand/Logo";
import { UserNav } from "@/components/UserNav";
import { AvatarStack } from "@/components/ui/Avatar";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getSpace } from "@/lib/spaces/queries";
import { themeOf, vibeOf } from "@/lib/spaces/meta";
import { SpaceDock } from "./SpaceDock";
import NoAccess from "@/app/not-found";

export default function SpaceLayout({ children, params }: LayoutProps<"/s/[id]">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <Shell params={params}>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ params, children }: { params: Promise<{ id: string }>; children: React.ReactNode }) {
  const { id } = await params;
  const user = await requireUser(`/s/${id}`);
  const supabase = await createClient();
  const found = await getSpace(supabase, id);
  if (!found || !found.members.some((m) => m.user_id === user.id)) return <NoAccess />;
  const { space, members } = found;
  const { data: mine } = await supabase
    .from("space_members")
    .select("spaces!inner(id, name, vibe)")
    .eq("user_id", user.id)
    .neq("space_id", id)
    .order("joined_at");
  const others = (mine ?? []).map((r) => r.spaces as unknown as { id: string; name: string; vibe: string });
  const theme = themeOf(space.theme);
  const vibe = vibeOf(space.vibe);
  const fg = theme.dark ? "text-[#fdf3e1]" : "text-ink";

  return (
    <div className="flex min-h-full flex-1 flex-col pb-24 sm:pb-10" style={{ background: theme.bg }} data-theme={space.theme}>
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-5 py-4 sm:px-8">
        <span className={theme.dark ? "rounded-2xl bg-[#fff7ee] px-2 py-1" : ""}>
          <Logo />
        </span>
        <nav className="flex items-center gap-1 text-sm font-semibold sm:gap-2">
          <Suspense fallback={<span className="h-9 w-24 animate-pulse rounded-full bg-white/70" />}>
            <UserNav />
          </Suspense>
        </nav>
      </header>
      <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-3xl shadow-paper" style={{ background: theme.chip }}>
              {vibe.emoji}
            </span>
            <div className="min-w-0">
              <details className="group relative">
                <summary className={`flex cursor-pointer list-none items-center gap-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl ${fg}`}>
                  <span className="truncate" data-testid="space-name">{space.name}</span>
                  <span className="text-base opacity-60 transition group-open:rotate-180" aria-label="Switch Space">▾</span>
                </summary>
                <div className="absolute left-0 z-50 mt-2 w-72 rounded-3xl bg-white p-2 shadow-lift">
                  <p className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wider text-ink-faint">Switch Space</p>
                  {(others ?? []).map((o) => (
                    <Link key={o.id} href={`/s/${o.id}`} className="flex items-center gap-2 rounded-2xl px-3 py-2 font-semibold text-ink hover:bg-paper">
                      <span>{vibeOf(o.vibe).emoji}</span>
                      <span className="truncate">{o.name}</span>
                    </Link>
                  ))}
                  {!others?.length && <p className="px-3 py-2 text-sm text-ink-soft">This is your only Space.</p>}
                  <Link href="/spaces" className="mt-1 flex items-center gap-2 rounded-2xl px-3 py-2 text-sm font-bold text-rose-deep hover:bg-rose-soft/50">
                    + All Spaces / new Space
                  </Link>
                </div>
              </details>
              <p className={`text-sm ${theme.dark ? "text-[#d9cdea]" : "text-ink-soft"}`}>
                {vibe.label} · {members.length} {members.length === 1 ? "person" : "people"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <AvatarStack people={members} size={34} max={6} />
            <SpaceDock spaceId={space.id} />
          </div>
        </div>
      </div>
      <div className="mx-auto mt-6 w-full max-w-6xl flex-1 px-5 sm:px-8">{children}</div>
    </div>
  );
}

function ShellSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-5 py-6 sm:px-8" aria-busy="true" aria-label="Opening your Space">
      <div className="h-10 w-32 animate-pulse rounded-full bg-white/70" />
      <div className="mt-8 flex items-center gap-3">
        <div className="h-14 w-14 animate-pulse rounded-2xl bg-white/70" />
        <div className="h-9 w-64 animate-pulse rounded-full bg-white/70" />
      </div>
      <div className="mt-8 h-72 animate-pulse rounded-[24px] bg-white/60" />
    </div>
  );
}
