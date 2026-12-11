import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getSpace } from "@/lib/spaces/queries";
import { GameRoom } from "@/components/play/GameRoom";

export const metadata: Metadata = { title: "Game" };

export default function GamePage({ params }: PageProps<"/s/[id]/play/[session]">) {
  return (
    <Suspense fallback={<div className="h-[60vh] animate-pulse rounded-[24px] bg-white/60" />}>
      <Game params={params} />
    </Suspense>
  );
}

async function Game({ params }: { params: Promise<{ id: string; session: string }> }) {
  const { id, session } = await params;
  const user = await requireUser(`/s/${id}/play/${session}`);
  const supabase = await createClient();
  const found = await getSpace(supabase, id);
  if (!found) return null;
  return (
    <GameRoom
      key={session}
      spaceId={id}
      sessionId={session}
      me={user.id}
      members={found.members.map((m) => ({ user_id: m.user_id, name: m.nickname || m.display_name, color: m.color, avatar_url: m.avatar_url }))}
    />
  );
}
