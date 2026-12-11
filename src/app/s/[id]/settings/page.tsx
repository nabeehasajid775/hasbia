import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getSpace } from "@/lib/spaces/queries";
import { sizeLimit } from "@/lib/spaces/meta";
import { InvitePanel } from "../InvitePanel";
import { DeleteForm, LeaveForm, MemberRow, SpaceDetailsForm } from "./SettingsForms";

export const metadata: Metadata = { title: "Space settings" };

export default function SettingsPage({ params }: PageProps<"/s/[id]/settings">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-[24px] bg-white/60" />}>
      <Settings params={params} />
    </Suspense>
  );
}

async function Settings({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/s/${id}/settings`);
  const supabase = await createClient();
  const found = await getSpace(supabase, id);
  if (!found) return null; // the layout shows the no-access page
  const { space, members } = found;
  const me = members.find((m) => m.user_id === user.id);
  const isOwner = me?.role === "owner";
  const limit = sizeLimit(space.size);
  const { data: invites } = await supabase
    .from("space_invites")
    .select("code, expires_at, max_uses, uses")
    .eq("space_id", id)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  const live = (invites ?? []).filter((i) => i.uses < i.max_uses);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="paper-card p-5 sm:p-7">
        <h2 className="mb-5 font-display text-2xl font-semibold">Space details</h2>
        <SpaceDetailsForm space={space} isOwner={isOwner} memberCount={members.length} />
      </section>

      <div className="space-y-6">
        <section className="paper-card p-5 sm:p-7">
          <h2 className="font-display text-2xl font-semibold">
            People <span className="text-ink-faint">· {members.length}/{limit}</span>
          </h2>
          <ul className="mt-4 space-y-2">
            {members.map((m) => (
              <MemberRow key={m.user_id} spaceId={id} member={m} isMe={m.user_id === user.id} canRemove={isOwner && m.user_id !== user.id} />
            ))}
          </ul>
        </section>
        {members.length < limit ? (
          <InvitePanel spaceId={id} invites={live} roomLeft={limit - members.length} />
        ) : (
          <p className="rounded-3xl bg-white/70 p-5 text-sm text-ink-soft">
            Every spot is taken, so invite links are paused.
            {space.size === "duo" && isOwner && " Switch the Space to a group to invite more people."}
          </p>
        )}
      </div>

      <section className="paper-card space-y-6 border-2 border-rose-soft p-5 sm:p-7 lg:col-span-2">
        <LeaveForm spaceId={id} isOwner={isOwner} memberCount={members.length} />
        {isOwner && <DeleteForm spaceId={id} name={space.name} />}
      </section>
    </div>
  );
}
