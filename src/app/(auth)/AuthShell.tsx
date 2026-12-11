import type { ReactNode } from "react";
import { Logo } from "@/components/brand/Logo";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center px-5 pb-16 pt-6 sm:pt-10">
      <Logo />
      <div className="animate-rise relative mt-8 w-full max-w-md">
        <span className="tape -top-3 left-1/2 -translate-x-1/2 rotate-[-3deg]" aria-hidden="true" />
        <div className="paper-card p-6 sm:p-8">
          <h1 className="font-display text-3xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1.5 text-ink-soft">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </main>
  );
}

export function FormSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-busy="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-[74px] animate-pulse rounded-2xl bg-paper" />
      ))}
      <div className="h-12 animate-pulse rounded-full bg-rose-soft/60" />
    </div>
  );
}
