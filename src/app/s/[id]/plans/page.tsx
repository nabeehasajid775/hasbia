import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getSpace } from "@/lib/spaces/queries";
import { parseEvent } from "@/lib/plans/events";
import { bucketData } from "@/lib/items/schemas";
import { PlansBoard, type BucketRow } from "@/components/plans/PlansBoard";

export const metadata: Metadata = { title: "Plans" };

export default function PlansPage({ params }: PageProps<"/s/[id]/plans">) {
  return (
    <Suspense fallback={<div className="h-[60vh] animate-pulse rounded-[24px] bg-white/60" />}>
      <Plans params={params} />
    </Suspense>
  );
}

async function Plans({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/s/${id}/plans`);
  const supabase = await createClient();
  const found = await getSpace(supabase, id);
  if (!found) return null;
  const [ev, bk] = await Promise.all([
    supabase.from("events").select("*").eq("space_id", id).order("starts_at").limit(1000),
    supabase.from("items").select("id, author_id, created_at, data").eq("space_id", id).eq("kind", "bucket").order("created_at").limit(500),
  ]);
  const error = ev.error ?? bk.error;
  if (error) return <p className="paper-card p-8 text-center text-ink-soft">Couldn&apos;t load plans: {error.message}. Refresh to try again.</p>;
  const bucket: BucketRow[] = [];
  for (const r of bk.data ?? []) {
    const d = bucketData.safeParse(r.data);
    if (d.success) bucket.push({ id: r.id, author_id: r.author_id, created_at: r.created_at, data: d.data });
  }
  return (
    <PlansBoard
      spaceId={id}
      me={user.id}
      isOwner={found.members.find((m) => m.user_id === user.id)?.role === "owner"}
      vibe={found.space.vibe}
      names={Object.fromEntries(found.members.map((m) => [m.user_id, m.nickname || m.display_name]))}
      initialEvents={(ev.data ?? []).map((r) => parseEvent(r))}
      initialBucket={bucket}
    />
  );
}
