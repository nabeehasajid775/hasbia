"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";
import type { FormState } from "@/components/ui/form";

export async function updateProfile(_: FormState, form: FormData): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/me");
  const display_name = String(form.get("display_name") ?? "").trim();
  const bio = String(form.get("bio") ?? "").trim();
  const color = String(form.get("color") ?? "");
  const avatarRaw = form.get("avatar_path");
  if (!display_name || display_name.length > 40) return { error: "Your name needs 1 to 40 characters." };
  if (bio.length > 160) return { error: "Keep your bio under 160 characters." };
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) return { error: "Pick a colour." };

  const patch: { display_name: string; bio: string; color: string; avatar_path?: string | null } = { display_name, bio, color };
  if (typeof avatarRaw === "string") {
    if (avatarRaw === "") patch.avatar_path = null;
    else if (avatarRaw.startsWith(`avatars/${user.id}/`)) patch.avatar_path = avatarRaw;
    else return { error: "That photo couldn't be used." };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(patch).eq("id", user.id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: "Profile saved ✓" };
}
