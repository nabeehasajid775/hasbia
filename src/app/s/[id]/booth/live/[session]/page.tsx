import type { Metadata } from "next";
import { Suspense } from "react";
import { LiveBoothClient } from "@/components/booth/ClientOnly";
import { getMyProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Live booth" };

export default function LiveBoothPage({ params }: PageProps<"/s/[id]/booth/live/[session]">) {
  return (
    <Suspense fallback={<div className="h-[60vh] animate-pulse rounded-[24px] bg-white/60" />}>
      <Live params={params} />
    </Suspense>
  );
}

async function Live({ params }: { params: Promise<{ id: string; session: string }> }) {
  const { id, session } = await params;
  if (!/^[a-z0-9-]{6,40}$/i.test(session)) return <p className="paper-card p-8 text-center">That live booth link isn&apos;t valid.</p>;
  const me = await getMyProfile();
  if (!me) return null;
  const supabase = await createClient();
  const [{ data: space }, { data: member }] = await Promise.all([
    supabase.from("spaces").select("id, name").eq("id", id).maybeSingle(),
    supabase.from("space_members").select("nickname").eq("space_id", id).eq("user_id", me.id).maybeSingle(),
  ]);
  if (!space) return null; // the layout shows the no-access page
  return <LiveBoothClient space={{ id: space.id, name: space.name, me: me.id }} myName={member?.nickname || me.display_name} session={session} />;
}
