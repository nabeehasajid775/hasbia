"use client";

import { useFormStatus } from "react-dom";
import type { ComponentProps, ReactNode } from "react";

export type FormState = { error?: string; ok?: string; fields?: Record<string, string> } | undefined;

export function SubmitButton({
  children,
  pendingText,
  className = "btn btn-primary",
  ...rest
}: ComponentProps<"button"> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || rest.disabled} className={className} aria-busy={pending} {...rest}>
      {pending && <Spinner />}
      {pending && pendingText ? pendingText : children}
    </button>
  );
}

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
    />
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-faint">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "w-full rounded-2xl border-0 bg-paper px-4 py-3 text-base text-ink shadow-[inset_0_0_0_1.5px_rgba(43,27,23,0.1)] outline-none transition placeholder:text-ink-faint focus:bg-white focus:shadow-[inset_0_0_0_2px_var(--color-rose)]";

export function FormMessage({ state }: { state: FormState }) {
  if (!state?.error && !state?.ok) return null;
  return (
    <p
      role={state.error ? "alert" : "status"}
      className={`rounded-2xl px-4 py-3 text-sm font-semibold ${
        state.error ? "bg-rose-soft/70 text-rose-deep" : "bg-sage/30 text-[#2f6b3f]"
      }`}
    >
      {state.error ?? state.ok}
    </p>
  );
}
