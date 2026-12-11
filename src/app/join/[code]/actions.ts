"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";
import type { FormState } from "@/components/ui/form";

export async function acceptInvite(_: FormState, form: FormData): Promise<FormState> {
  const code = String(form.get("code") ?? "");
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/join/${code}`)}`);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("join_space", { invite_code: code });
  if (error || !data) {
    const m = error?.message ?? "";
    return { error: m.includes("full") ? "This Space is already full." : m.includes("invalid") ? "This invite link has expired or was used up. Ask for a new one." : m || "Couldn't join." };
  }
  revalidatePath("/spaces");
  redirect(`/s/${data}`);
}
