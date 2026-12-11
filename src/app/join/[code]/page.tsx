import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/brand/Logo";
import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { sizeLimit, vibeOf } from "@/lib/spaces/meta";
import { JoinButton } from "./JoinButton";

export const metadata: Metadata = { title: "You're invited" };

export default function JoinPage({ params }: PageProps<"/join/[code]">) {
  return (
    <main className="flex flex-1 flex-col items-center px-5 pb-16 pt-6 sm:pt-10">
      <Logo />
      <div className="relative mt-8 w-full max-w-md">
        <span className="tape -top-3 left-1/2 -translate-x-1/2 rotate-[3deg]" aria-hidden="true" />
        <div className="paper-card p-6 text-center sm:p-8">
          <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-paper" aria-busy="true" />}>
            <Invite params={params} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

async function Invite({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const supabase = await createClient();
  const [{ data, error }, user] = await Promise.all([
    supabase.rpc("invite_preview", { invite_code: code }),
    getSessionUser(),
  ]);
  const invite = data?.[0];

  if (error) {
    return <Problem emoji="🔌" title="Couldn't load this invite" body="Something went wrong reaching Hasbia. Refresh to try again." />;
  }
  if (!invite) {
    return <Problem emoji="🤔" title="This link doesn't work" body="It may have been mistyped or turned off. Ask whoever sent it for a new one." />;
  }
  const vibe = vibeOf(invite.vibe);
  const next = encodeURIComponent(`/join/${code}`);

  if (invite.already_member) {
    return (
      <>
        <p className="text-5xl">{vibe.emoji}</p>
        <h1 className="mt-3 font-display text-3xl font-semibold">You&apos;re already in {invite.name}</h1>
        <Link href={`/s/${invite.space_id}`} className="btn btn-primary mt-6 w-full py-3.5">Open it</Link>
      </>
    );
  }
  if (!invite.valid) {
    const full = invite.member_count >= sizeLimit(invite.size);
    return (
      <Problem
        emoji={full ? "🫙" : "⌛"}
        title={full ? `${invite.name} is full` : "This invite has expired"}
        body={full ? "Every spot in this Space is taken." : "Invite links expire or run out of uses. Ask for a fresh one."}
      />
    );
  }

  return (
    <>
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-deep">You&apos;re invited 💌</p>
      <p className="mt-4 text-6xl">{vibe.emoji}</p>
      <h1 className="mt-3 font-display text-3xl font-semibold" data-testid="invite-space-name">{invite.name}</h1>
      <p className="mt-1 text-ink-soft">
        A {vibe.label.toLowerCase()} Space · {invite.member_count} {invite.member_count === 1 ? "person" : "people"} so far
      </p>
      <div className="mt-6">
        {user ? (
          <JoinButton code={code} name={invite.name} />
        ) : (
          <div className="space-y-2">
            <Link href={`/signup?next=${next}`} className="btn btn-primary w-full py-3.5 text-lg">Create an account to join</Link>
            <Link href={`/login?next=${next}`} className="btn btn-ghost w-full py-3">I already have an account</Link>
          </div>
        )}
      </div>
    </>
  );
}

function Problem({ emoji, title, body }: { emoji: string; title: string; body: string }) {
  return (
    <>
      <p className="text-5xl">{emoji}</p>
      <h1 className="mt-3 font-display text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-ink-soft">{body}</p>
      <Link href="/" className="btn btn-ghost mt-6">Go to Hasbia</Link>
    </>
  );
}
