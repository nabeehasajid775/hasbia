"use client";

import { useMemo, useState, type ReactNode } from "react";
import { spaceStripStore, type SpaceTarget } from "@/lib/booth/spaceStore";
import type { StripStore } from "@/lib/booth/store";

type Target = { saveLabel: string; savedLabel: string; collectionHref: string; collectionLabel: string; extra?: ReactNode };

/** Gives the Decorator a store that saves into the Space, plus a "pin to the wall" toggle. */
export function SpaceSaveTarget({ space, children }: { space: SpaceTarget; children: (store: StripStore, target: Target) => ReactNode }) {
  const [pin, setPin] = useState(true);
  const store = useMemo(() => spaceStripStore(space, { pinToWall: () => pin }), [space, pin]);
  const target: Target = {
    saveLabel: `Save to ${space.name}`,
    savedLabel: `Saved to ${space.name} ✿`,
    collectionHref: `/s/${space.id}/booth/collection`,
    collectionLabel: "See the collection",
    extra: (
      <label className="flex cursor-pointer items-center justify-center gap-2 text-sm font-semibold text-ink-soft">
        <input
          type="checkbox"
          checked={pin}
          onChange={(e) => setPin(e.target.checked)}
          className="h-4 w-4 accent-[var(--color-rose)]"
        />
        Also stick it on the Room wall
      </label>
    ),
  };
  return <>{children(store, target)}</>;
}
