import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getSpace, signAvatars } from "@/lib/spaces/queries";
import { sizeLimit, themeOf } from "@/lib/spaces/meta";
import { WALL_KINDS, parseWallRow, type WallRow } from "@/lib/items/schemas";
import { RoomWall } from "@/components/room/RoomWall";
import { InvitePanel } from "./InvitePanel";

export default function RoomPage({ params, searchParams }: PageProps<"/s/[id]">) {
  return (
    <Suspense fallback={<RoomSkeleton />}>
      <Room params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Room({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const welcome = (await searchParams).welcome === "1";
  const user = await requireUser(`/s/${id}`);
  const supabase = await createClient();
  const found = await getSpace(supabase, id);
  if (!found) return null; // the layout shows the no-access page
  const { space, members } = found;
  const theme = themeOf(space.theme);
  const limit = sizeLimit(space.size);
  const me = members.find((m) => m.user_id === user.id);

  const [itemsRes, reactionsRes, commentsRes, invitesRes] = await Promise.all([
    supabase
      .from("items")
      .select("id, space_id, author_id, kind, data, wall, pinned_at, created_at")
      .eq("space_id", id)
      .in("kind", [...WALL_KINDS])
      .not("wall", "is", null)
      .order("created_at")
      .limit(300),
    supabase.from("reactions").select("item_id, user_id, emoji").eq("space_id", id),
    supabase.from("comments").select("id, item_id, author_id, body, created_at").eq("space_id", id).order("created_at").limit(2000),
    supabase
      .from("space_invites")
      .select("code, expires_at, max_uses, uses")
      .eq("space_id", id)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }),
  ]);
  const error = itemsRes.error ?? reactionsRes.error ?? commentsRes.error;
  if (error) {
    return (
      <div className="paper-card p-8 text-center">
        <p className="text-4xl">🔌</p>
        <p className="font-display mt-2 text-2xl font-semibold">Couldn&apos;t load the wall</p>
        <p className="mt-1 text-ink-soft">{error.message}. Refresh to try again.</p>
      </div>
    );
  }
  const items = (itemsRes.data ?? []).map(parseWallRow).filter((x): x is WallRow => Boolean(x));
  const paths = items.flatMap((i) => ("path" in i.data ? [i.data.path] : []));
  const signed: Record<string, string> = {};
  if (paths.length) {
    const sign = await signAvatars(supabase, paths);
    paths.forEach((p) => {
      const u = sign(p);
      if (u) signed[p] = u;
    });
  }
  const live = (invitesRes.data ?? []).filter((i) => i.uses < i.max_uses);
  const roomLeft = limit - members.length;

  return (
    <div className="space-y-6">
      {(welcome || members.length === 1) && roomLeft > 0 && (
        <div className="grid items-start gap-4 rounded-[28px] bg-white/70 p-4 sm:p-5 lg:grid-cols-[1fr_1.1fr]">
          <div className="p-2">
            <p className="text-4xl">{welcome ? "🎉" : "💌"}</p>
            <h2 className={`font-display mt-2 text-2xl font-semibold`}>{welcome ? `${space.name} is ready` : "It's quiet in here"}</h2>
            <p className="mt-1 text-ink-soft">Send your people the invite link. They&apos;ll land right here once they join.</p>
          </div>
          <InvitePanel spaceId={id} invites={live} roomLeft={roomLeft} compact />
        </div>
      )}
      <RoomWall
        spaceId={id}
        me={user.id}
        isOwner={me?.role === "owner"}
        dark={theme.dark}
        members={members.map((m) => ({ user_id: m.user_id, name: m.nickname || m.display_name, color: m.color, avatar_url: m.avatar_url, role: m.role }))}
        initialItems={items}
        initialReactions={reactionsRes.data ?? []}
        initialComments={commentsRes.data ?? []}
        signed={signed}
      />
      {members.length > 1 && roomLeft > 0 && (
        <details className="rounded-[24px] bg-white/70 p-4">
          <summary className="cursor-pointer font-bold text-ink-soft">💌 Invite more people ({roomLeft} {roomLeft === 1 ? "spot" : "spots"} left)</summary>
          <div className="mt-3">
            <InvitePanel spaceId={id} invites={live} roomLeft={roomLeft} compact />
          </div>
        </details>
      )}
    </div>
  );
}

function RoomSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the wall">
      <div className="flex gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-10 w-24 animate-pulse rounded-full bg-white/70" />
        ))}
      </div>
      <div className="mt-4 h-[60dvh] animate-pulse rounded-[28px] bg-white/50" />
    </div>
  );
}
