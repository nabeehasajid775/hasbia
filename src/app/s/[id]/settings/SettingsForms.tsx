"use client";

import { useActionState, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Field, FormMessage, SubmitButton, inputClass } from "@/components/ui/form";
import { THEMES, THEME_KEYS } from "@/lib/spaces/meta";
import type { Member } from "@/lib/spaces/queries";
import { deleteSpace, leaveSpace, removeMember, setNickname, updateSpace } from "../actions";

export function SpaceDetailsForm({
  space,
  isOwner,
  memberCount,
}: {
  space: { id: string; name: string; theme: string; size: string };
  isOwner: boolean;
  memberCount: number;
}) {
  const [state, action] = useActionState(updateSpace, undefined);
  const [theme, setTheme] = useState(space.theme);
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="space_id" value={space.id} />
      <fieldset disabled={!isOwner} className="space-y-5 disabled:opacity-70">
        <Field label="Name">
          <input name="name" defaultValue={space.name} maxLength={60} required className={inputClass} />
        </Field>
        <div>
          <span className="mb-2 block text-sm font-bold">Theme</span>
          <div className="flex flex-wrap gap-2">
            {THEME_KEYS.map((k) => (
              <label key={k} className="cursor-pointer text-center">
                <input type="radio" name="theme" value={k} checked={theme === k} onChange={() => setTheme(k)} className="peer sr-only" />
                <span
                  className="block h-12 w-12 rounded-2xl shadow-paper ring-offset-2 transition peer-checked:ring-[3px] peer-checked:ring-rose peer-focus-visible:ring-[3px] peer-focus-visible:ring-ink"
                  style={{ background: THEMES[k].bg }}
                />
                <span className="mt-1 block text-[11px] font-semibold text-ink-soft">{THEMES[k].label}</span>
              </label>
            ))}
          </div>
        </div>
        <Field label="Size" hint={memberCount > 2 ? "It has more than 2 people, so it stays a group." : undefined}>
          <select name="size" defaultValue={space.size} className={inputClass}>
            <option value="duo" disabled={memberCount > 2}>Duo (2 people)</option>
            <option value="group">Group (up to 12)</option>
          </select>
        </Field>
      </fieldset>
      {isOwner ? (
        <>
          <FormMessage state={state} />
          <SubmitButton pendingText="Saving…" className="btn btn-primary px-6 py-3">Save changes</SubmitButton>
        </>
      ) : (
        <p className="text-sm text-ink-faint">Only the owner can change the name, theme and size.</p>
      )}
    </form>
  );
}

export function MemberRow({
  spaceId,
  member,
  isMe,
  canRemove,
}: {
  spaceId: string;
  member: Member;
  isMe: boolean;
  canRemove: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const [state, remove] = useActionState(removeMember, undefined);
  const [nickState, saveNick] = useActionState(setNickname, undefined);
  return (
    <li className="rounded-2xl bg-paper p-3" data-testid="settings-member">
      <div className="flex items-center gap-3">
        <Avatar person={member} size={40} ring={false} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {member.display_name}
            {isMe && <span className="text-ink-faint"> (you)</span>}
          </p>
          <p className="text-xs text-ink-faint">
            {member.role === "owner" ? "Owner" : "Member"} · joined {new Date(member.joined_at).toLocaleDateString()}
          </p>
        </div>
        {canRemove &&
          (confirm ? (
            <form action={remove} className="flex items-center gap-1">
              <input type="hidden" name="space_id" value={spaceId} />
              <input type="hidden" name="user_id" value={member.user_id} />
              <SubmitButton className="btn bg-rose-deep px-3 py-1.5 text-sm text-white" pendingText="…">Remove</SubmitButton>
              <button type="button" onClick={() => setConfirm(false)} className="btn btn-ghost px-3 py-1.5 text-sm">Keep</button>
            </form>
          ) : (
            <button type="button" onClick={() => setConfirm(true)} className="text-sm font-bold text-rose-deep hover:underline">
              Remove
            </button>
          ))}
      </div>
      {isMe && (
        <form action={saveNick} className="mt-3 flex gap-2">
          <input type="hidden" name="space_id" value={spaceId} />
          <input
            name="nickname"
            defaultValue={member.nickname ?? ""}
            maxLength={40}
            placeholder="Nickname in this Space (optional)"
            className={`${inputClass} py-2 text-sm`}
          />
          <SubmitButton className="btn btn-ghost shrink-0 px-4 py-2 text-sm" pendingText="…">Save</SubmitButton>
        </form>
      )}
      {(state?.error || nickState?.error || nickState?.ok) && (
        <p className={`mt-2 text-xs font-semibold ${state?.error || nickState?.error ? "text-rose-deep" : "text-[#2f6b3f]"}`}>
          {state?.error ?? nickState?.error ?? nickState?.ok}
        </p>
      )}
    </li>
  );
}

export function LeaveForm({ spaceId, isOwner, memberCount }: { spaceId: string; isOwner: boolean; memberCount: number }) {
  const [confirm, setConfirm] = useState(false);
  const [state, leave] = useActionState(leaveSpace, undefined);
  const note =
    memberCount === 1
      ? "You're the only one here, so leaving deletes this Space and everything in it."
      : isOwner
        ? "Ownership passes to the person who has been here longest."
        : "You can come back later with a new invite link.";
  return (
    <div>
      <h3 className="font-bold">Leave this Space</h3>
      <p className="text-sm text-ink-soft">{note}</p>
      {confirm ? (
        <form action={leave} className="mt-3 flex flex-wrap gap-2">
          <input type="hidden" name="space_id" value={spaceId} />
          <SubmitButton className="btn bg-rose-deep px-5 py-2.5 text-white" pendingText="Leaving…">Yes, leave</SubmitButton>
          <button type="button" onClick={() => setConfirm(false)} className="btn btn-ghost px-5 py-2.5">Stay</button>
        </form>
      ) : (
        <button type="button" onClick={() => setConfirm(true)} className="btn btn-ghost mt-3 px-5 py-2.5 text-rose-deep">
          Leave Space
        </button>
      )}
      <div className="mt-2">
        <FormMessage state={state} />
      </div>
    </div>
  );
}

export function DeleteForm({ spaceId, name }: { spaceId: string; name: string }) {
  const [state, del] = useActionState(deleteSpace, undefined);
  const [typed, setTyped] = useState("");
  return (
    <form action={del}>
      <h3 className="font-bold">Delete this Space</h3>
      <p className="text-sm text-ink-soft">
        Deletes it for everyone, with everything inside. This can&apos;t be undone. Type <b>{name}</b> to confirm.
      </p>
      <input type="hidden" name="space_id" value={spaceId} />
      <div className="mt-3 flex flex-wrap gap-2">
        <input name="confirm" value={typed} onChange={(e) => setTyped(e.target.value)} className={`${inputClass} max-w-xs py-2`} aria-label="Type the Space name to confirm" />
        <SubmitButton disabled={typed.trim() !== name} className="btn bg-rose-deep px-5 py-2.5 text-white" pendingText="Deleting…">
          Delete forever
        </SubmitButton>
      </div>
      <div className="mt-2">
        <FormMessage state={state} />
      </div>
    </form>
  );
}
