"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { acceptInvite } from "./actions";

export function JoinButton({ code, name }: { code: string; name: string }) {
  const [state, action] = useActionState(acceptInvite, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="code" value={code} />
      <SubmitButton className="btn btn-primary w-full py-3.5 text-lg" pendingText="Joining…">
        Join {name}
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
