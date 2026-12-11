import type { Metadata } from "next";
import { Suspense } from "react";
import { LiveLobbyClient, PhotoboothClient } from "@/components/booth/ClientOnly";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Photobooth" };

/** The photobooth inside a Space: strips save into the Space's shared collection (and the wall). */
export default function SpaceBoothPage({ params }: PageProps<"/s/[id]/booth">) {
  return (
    <div className="-mx-5 sm:-mx-8">
      <Suspense fallback={<div className="mx-5 h-[60vh] animate-pulse rounded-[24px] bg-white/60 sm:mx-8" />}>
        <Booth params={params} />
      </Suspense>
    </div>
  );
}

async function Booth({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/s/${id}/booth`);
  const supabase = await createClient();
  const { data: space } = await supabase.from("spaces").select("id, name").eq("id", id).maybeSingle();
  if (!space) return null; // layout shows the no-access page
  return (
    <>
      <LiveLobbyClient spaceId={space.id} />
      <PhotoboothClient space={{ id: space.id, name: space.name, me: user.id }} />
    </>
  );
}
