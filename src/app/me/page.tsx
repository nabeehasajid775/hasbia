import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { getMyProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { signAvatars } from "@/lib/spaces/queries";
import { redirect } from "next/navigation";
import { ProfileForm } from "./ProfileForm";

export const metadata: Metadata = { title: "Your profile" };

export default function MePage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-xl flex-1 px-5 pb-20 pt-4 sm:px-8">
        <h1 className="font-display text-4xl font-semibold tracking-tight">Your profile</h1>
        <p className="mt-2 text-ink-soft">This is how you show up in every Space you&apos;re in.</p>
        <div className="paper-card mt-6 p-6 sm:p-8">
          <Suspense fallback={<div className="h-80 animate-pulse rounded-2xl bg-paper" />}>
            <Profile />
          </Suspense>
        </div>
      </main>
    </>
  );
}

async function Profile() {
  const me = await getMyProfile();
  if (!me) redirect("/login?next=/me");
  const sign = await signAvatars(await createClient(), [me.avatar_path]);
  return <ProfileForm profile={me} avatarUrl={sign(me.avatar_path)} />;
}
