"use client";

import { useState } from "react";
import { CreateSpaceForm } from "./CreateSpaceForm";

export function NewSpaceCard({ startOpen = false, wide = true }: { startOpen?: boolean; wide?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="group grid min-h-[190px] place-items-center rounded-[24px] border-2 border-dashed border-ink/15 p-6 text-center transition hover:border-rose hover:bg-white/60"
      >
        <span>
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-rose text-2xl text-white shadow-[0_3px_0_var(--color-rose-deep)] transition group-hover:rotate-90">
            +
          </span>
          <span className="mt-3 block font-display text-xl font-semibold">New Space</span>
          <span className="block text-sm text-ink-soft">For a partner, a bestie or the whole crew</span>
        </span>
      </button>
    );
  }
  return (
    <div className={`paper-card animate-rise p-5 sm:p-6 ${wide ? "sm:col-span-2" : ""}`}>
      <h2 className="mb-4 font-display text-2xl font-semibold">Make a new Space</h2>
      <CreateSpaceForm onCancel={startOpen ? undefined : () => setOpen(false)} />
    </div>
  );
}
