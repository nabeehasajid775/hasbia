import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getSpace, signAvatars } from "@/lib/spaces/queries";
import { stripData } from "@/lib/items/schemas";
import { SpaceCollection, type SpaceStrip } from "@/components/booth/SpaceCollection";

export const metadata: Metadata = { title: "Strip collection" };

export default function CollectionPage({ params }: PageProps<"/s/[id]/booth/collection">) {
  return (
    <Suspense fallback={<div className="h-[50vh] animate-pulse rounded-[24px] bg-white/60" />}>
      <Collection params={params} />
    </Suspense>
  );
}

async function Collection({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/s/${id}/booth/collection`);
  const supabase = await createClient();
  const found = await getSpace(supabase, id);
  if (!found) return null;
  const { data, error } = await supabase
    .from("items")
    .select("id, author_id, data, wall, created_at")
    .eq("space_id", id)
    .eq("kind", "strip")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) {
    return <p className="paper-card p-8 text-center text-ink-soft">Couldn&apos;t load the collection: {error.message}. Refresh to try again.</p>;
  }
  const strips: SpaceStrip[] = [];
  for (const r of data ?? []) {
    const d = stripData.safeParse(r.data);
    if (d.success) strips.push({ id: r.id, author_id: r.author_id, created_at: r.created_at, onWall: r.wall !== null, ...d.data, url: null });
  }
  const sign = await signAvatars(supabase, strips.map((s) => s.path));
  strips.forEach((s) => (s.url = sign(s.path)));
  const me = found.members.find((m) => m.user_id === user.id);
  return (
    <SpaceCollection
      space={{ id, name: found.space.name, me: user.id }}
      isOwner={me?.role === "owner"}
      members={Object.fromEntries(found.members.map((m) => [m.user_id, m.nickname || m.display_name]))}
      initial={strips}
    />
  );
}
