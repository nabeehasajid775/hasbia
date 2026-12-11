import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getSpace } from "@/lib/spaces/queries";
import { MemoriesBoard } from "@/components/memories/MemoriesBoard";

export const metadata: Metadata = { title: "Memories" };

export default function MemoriesPage({ params }: PageProps<"/s/[id]/memories">) {
  return (
    <Suspense fallback={<div className="h-[60vh] animate-pulse rounded-[24px] bg-white/60" />}>
      <Memories params={params} />
    </Suspense>
  );
}

async function Memories({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/s/${id}/memories`);
  const supabase = await createClient();
  const found = await getSpace(supabase, id);
  if (!found) return null;
  return (
    <MemoriesBoard
      spaceId={id}
      me={user.id}
      isOwner={found.members.find((m) => m.user_id === user.id)?.role === "owner"}
      members={found.members.map((m) => ({ user_id: m.user_id, name: m.nickname || m.display_name, color: m.color, avatar_url: m.avatar_url, role: m.role }))}
    />
  );
}
