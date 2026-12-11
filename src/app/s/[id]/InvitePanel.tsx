"use client";

import { useActionState, useEffect, useState } from "react";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { createInvite, revokeInvite } from "./actions";

type Invite = { code: string; expires_at: string; max_uses: number; uses: number };

export function InvitePanel({
  spaceId,
  invites,
  roomLeft,
  compact = false,
}: {
  spaceId: string;
  invites: Invite[];
  roomLeft: number;
  compact?: boolean;
}) {
  const [state, create] = useActionState(createInvite, undefined);
  const shown = compact ? invites.slice(0, 1) : invites;
  return (
    <section className="paper-card p-5 sm:p-6" data-testid="invite-panel">
      <h3 className="font-display text-xl font-semibold">Invite your people</h3>
      <p className="mt-1 text-sm text-ink-soft">
        Anyone with the link can join after signing in. {roomLeft === 1 ? "There's 1 spot left." : `There are ${roomLeft} spots left.`}
      </p>
      <div className="mt-4 space-y-3">
        {shown.map((inv) => (
          <InviteRow key={inv.code} spaceId={spaceId} invite={inv} showRevoke={!compact} />
        ))}
      </div>
      <form action={create} className="mt-4 flex flex-wrap items-center gap-2">
        <input type="hidden" name="space_id" value={spaceId} />
        {!compact && (
          <>
            <label className="text-sm text-ink-soft">
              Lasts{" "}
              <select name="days" defaultValue="14" className="rounded-full bg-paper px-2 py-1 font-semibold">
                <option value="1">1 day</option>
                <option value="7">7 days</option>
                <option value="14">14 days</option>
                <option value="30">30 days</option>
              </select>
            </label>
            <label className="text-sm text-ink-soft">
              for{" "}
              <select name="max_uses" defaultValue={String(Math.min(10, Math.max(1, roomLeft)))} className="rounded-full bg-paper px-2 py-1 font-semibold">
                {[1, 2, 5, 10, 25, 50].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "person" : "people"}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <SubmitButton className={shown.length ? "btn btn-ghost px-4 py-2 text-sm" : "btn btn-primary px-5 py-3"} pendingText="Making link…">
          {shown.length ? "New link" : "💌 Make an invite link"}
        </SubmitButton>
      </form>
      <div className="mt-3">
        <FormMessage state={state} />
      </div>
    </section>
  );
}

function InviteRow({ spaceId, invite, showRevoke }: { spaceId: string; invite: Invite; showRevoke: boolean }) {
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);
  const [state, revoke] = useActionState(revokeInvite, undefined);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- origin is only known in the browser
  useEffect(() => setOrigin(window.location.origin), []);
  const url = `${origin}/join/${invite.code}`;
  const left = invite.max_uses - invite.uses;
  const expires = new Date(invite.expires_at).toLocaleDateString(undefined, { month: "short", day: "numeric" });

  async function copy() {
    try {
      if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) {
        await navigator.share({ title: "Join me on Hasbia", url });
      } else {
        await navigator.clipboard.writeText(url);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* user cancelled share */
    }
  }

  return (
    <div className="rounded-2xl bg-paper p-3">
      <div className="flex items-center gap-2">
        <input
          readOnly
          value={url}
          data-testid="invite-url"
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 truncate bg-transparent font-mono text-sm text-ink outline-none"
          aria-label="Invite link"
        />
        <button type="button" onClick={copy} className="btn btn-primary shrink-0 px-3 py-1.5 text-sm">
          {copied ? "Copied ✓" : "Copy"}
        </button>
      </div>
      <div className="mt-1.5 flex items-center justify-between text-xs text-ink-faint">
        <span>
          {left} {left === 1 ? "use" : "uses"} left · until {expires}
        </span>
        {showRevoke && (
          <form action={revoke}>
            <input type="hidden" name="space_id" value={spaceId} />
            <input type="hidden" name="code" value={invite.code} />
            <SubmitButton className="font-bold text-rose-deep hover:underline" pendingText="…">
              Turn off
            </SubmitButton>
          </form>
        )}
      </div>
      {state?.error && <p className="mt-1 text-xs text-rose-deep">{state.error}</p>}
    </div>
  );
}
