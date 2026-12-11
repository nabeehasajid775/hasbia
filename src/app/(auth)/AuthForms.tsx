"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Field, FormMessage, SubmitButton, inputClass } from "@/components/ui/form";
import { signIn, signUp } from "./actions";

function useNext() {
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const qs = next ? `?next=${encodeURIComponent(next)}` : "";
  return { next, qs, linkError: params.get("error") === "link" };
}

export function LoginForm() {
  const { next, qs, linkError } = useNext();
  const [state, action] = useActionState(signIn, undefined);
  const invited = next.startsWith("/join/");
  return (
    <form action={action} className="space-y-4">
      {invited && (
        <p className="rounded-2xl bg-butter/50 px-4 py-3 text-sm font-semibold text-ink">
          Sign in to accept your invite 💌
        </p>
      )}
      {linkError && !state && (
        <FormMessage state={{ error: "That sign-in link has expired or was already used. Sign in below." }} />
      )}
      <input type="hidden" name="next" value={next} />
      <Field label="Email">
        <input name="email" type="email" autoComplete="email" required defaultValue={state?.fields?.email} className={inputClass} placeholder="you@example.com" />
      </Field>
      <Field label="Password">
        <input name="password" type="password" autoComplete="current-password" required className={inputClass} />
      </Field>
      <FormMessage state={state} />
      <SubmitButton className="btn btn-primary w-full py-3.5 text-base" pendingText="Signing in…">
        Sign in
      </SubmitButton>
      <p className="text-center text-sm text-ink-soft">
        New to Hasbia?{" "}
        <Link href={`/signup${qs}`} className="font-bold text-rose-deep underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}

export function SignupForm() {
  const { next, qs } = useNext();
  const [state, action] = useActionState(signUp, undefined);
  if (state?.ok) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-5xl">📬</p>
        <FormMessage state={state} />
        <Link href={`/login${qs}`} className="btn btn-ghost">Back to sign in</Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      {next.startsWith("/join/") && (
        <p className="rounded-2xl bg-butter/50 px-4 py-3 text-sm font-semibold text-ink">
          Make an account and you&apos;ll go straight to your invite 💌
        </p>
      )}
      <input type="hidden" name="next" value={next} />
      <Field label="Your name" hint="What your people see. You can change it later.">
        <input name="display_name" required maxLength={40} autoComplete="nickname" defaultValue={state?.fields?.display_name} className={inputClass} placeholder="Laila" />
      </Field>
      <Field label="Email">
        <input name="email" type="email" autoComplete="email" required defaultValue={state?.fields?.email} className={inputClass} placeholder="you@example.com" />
      </Field>
      <Field label="Password" hint="At least 8 characters.">
        <input name="password" type="password" autoComplete="new-password" required minLength={8} className={inputClass} />
      </Field>
      <FormMessage state={state} />
      <SubmitButton className="btn btn-primary w-full py-3.5 text-base" pendingText="Making your account…">
        Create account
      </SubmitButton>
      <p className="text-center text-sm text-ink-soft">
        Already have one?{" "}
        <Link href={`/login${qs}`} className="font-bold text-rose-deep underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
