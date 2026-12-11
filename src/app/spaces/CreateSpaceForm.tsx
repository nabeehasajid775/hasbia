"use client";

import { useActionState, useState } from "react";
import { Field, FormMessage, SubmitButton, inputClass } from "@/components/ui/form";
import { SIZES, VIBES, VIBE_KEYS, type SpaceSize, type Vibe } from "@/lib/spaces/meta";
import { createSpace } from "./actions";

export function CreateSpaceForm({ onCancel }: { onCancel?: () => void }) {
  const [state, action] = useActionState(createSpace, undefined);
  const [vibe, setVibe] = useState<Vibe>((state?.fields?.vibe as Vibe) || "besties");
  const [size, setSize] = useState<SpaceSize>((state?.fields?.size as SpaceSize) || VIBES[vibe].defaultSize);

  return (
    <form action={action} className="space-y-5">
      <fieldset>
        <legend className="mb-2 text-sm font-bold">Who is it for?</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {VIBE_KEYS.map((k) => {
            const v = VIBES[k];
            const on = vibe === k;
            return (
              <label
                key={k}
                className={`cursor-pointer rounded-2xl p-3 text-left transition ${
                  on ? "bg-rose-soft shadow-[inset_0_0_0_2px_var(--color-rose)]" : "bg-paper hover:bg-paper-deep"
                }`}
              >
                <input
                  type="radio"
                  name="vibe"
                  value={k}
                  checked={on}
                  onChange={() => {
                    setVibe(k);
                    setSize(v.defaultSize);
                  }}
                  className="sr-only"
                />
                <span className="text-2xl">{v.emoji}</span>
                <span className="mt-1 block text-sm font-bold">{v.label}</span>
                <span className="block text-xs text-ink-soft">{v.blurb}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-bold">How many people?</legend>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(SIZES) as SpaceSize[]).map((k) => (
            <label
              key={k}
              className={`cursor-pointer rounded-2xl p-3 transition ${
                size === k ? "bg-butter/70 shadow-[inset_0_0_0_2px_#e0b93a]" : "bg-paper hover:bg-paper-deep"
              }`}
            >
              <input type="radio" name="size" value={k} checked={size === k} onChange={() => setSize(k)} className="sr-only" />
              <span className="block font-bold">{k === "duo" ? "👫 " : "👯 "}{SIZES[k].label}</span>
              <span className="block text-xs text-ink-soft">{SIZES[k].blurb}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <Field label="Name your Space">
        <input
          name="name"
          required
          maxLength={60}
          defaultValue={state?.fields?.name}
          className={inputClass}
          placeholder={vibe === "couple" ? "Our little corner" : vibe === "crew" ? "The group chat" : "Us ♡"}
        />
      </Field>
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton className="btn btn-primary px-6 py-3" pendingText="Building your Space…">
          Create Space
        </SubmitButton>
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn btn-ghost px-5 py-3">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
