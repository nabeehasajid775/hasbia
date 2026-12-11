"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";
import { THEME_KEYS, type ThemeKey } from "@/lib/spaces/meta";
import type { FormState } from "@/components/ui/form";

function idFrom(form: FormData) {
  const id = String(form.get("space_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("bad space id");
  return id;
}

async function ctx() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return { user, supabase: await createClient() };
}

function done(id: string, ok: string): FormState {
  revalidatePath(`/s/${id}`, "layout");
  revalidatePath("/spaces");
  return { ok };
}

export async function updateSpace(_: FormState, form: FormData): Promise<FormState> {
  const id = idFrom(form);
  const { supabase } = await ctx();
  const name = String(form.get("name") ?? "").trim();
  const theme = String(form.get("theme") ?? "") as ThemeKey;
  const size = String(form.get("size") ?? "");
  if (!name || name.length > 60) return { error: "The name needs 1 to 60 characters." };
  if (!THEME_KEYS.includes(theme)) return { error: "Pick a theme." };
  if (size !== "duo" && size !== "group") return { error: "Pick duo or group." };
  const { data, error } = await supabase.from("spaces").update({ name, theme, size }).eq("id", id).select("id");
  if (error) {
    return { error: error.message.includes("too many members") ? "This Space has more than 2 people, so it can't become a duo." : error.message };
  }
  if (!data?.length) return { error: "Only the owner can change these settings." };
  return done(id, "Saved ✓");
}

export async function setNickname(_: FormState, form: FormData): Promise<FormState> {
  const id = idFrom(form);
  const { supabase, user } = await ctx();
  const nickname = String(form.get("nickname") ?? "").trim().slice(0, 40) || null;
  const { error } = await supabase.from("space_members").update({ nickname }).eq("space_id", id).eq("user_id", user.id);
  if (error) return { error: error.message };
  return done(id, "Nickname saved ✓");
}

export async function removeMember(_: FormState, form: FormData): Promise<FormState> {
  const id = idFrom(form);
  const { supabase } = await ctx();
  const userId = String(form.get("user_id") ?? "");
  const { data, error } = await supabase.from("space_members").delete().eq("space_id", id).eq("user_id", userId).select("user_id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Only the owner can remove people." };
  return done(id, "Removed.");
}

export async function createInvite(_: FormState, form: FormData): Promise<FormState> {
  const id = idFrom(form);
  const { supabase, user } = await ctx();
  const days = Math.min(30, Math.max(1, Number(form.get("days") ?? 14) || 14));
  const maxUses = Math.min(50, Math.max(1, Number(form.get("max_uses") ?? 10) || 10));
  const { error } = await supabase.from("space_invites").insert({
    space_id: id,
    created_by: user.id,
    expires_at: new Date(Date.now() + days * 86400_000).toISOString(),
    max_uses: maxUses,
  });
  if (error) return { error: `Couldn't make a link: ${error.message}` };
  return done(id, "New invite link ready ✓");
}

export async function revokeInvite(_: FormState, form: FormData): Promise<FormState> {
  const id = idFrom(form);
  const { supabase } = await ctx();
  const code = String(form.get("code") ?? "");
  const { error } = await supabase.from("space_invites").delete().eq("space_id", id).eq("code", code);
  if (error) return { error: error.message };
  return done(id, "Link turned off.");
}

export async function leaveSpace(_: FormState, form: FormData): Promise<FormState> {
  const id = idFrom(form);
  const { supabase } = await ctx();
  const { error } = await supabase.rpc("leave_space", { sid: id });
  if (error) return { error: error.message };
  revalidatePath("/spaces");
  redirect("/spaces?left=1");
}

export async function deleteSpace(_: FormState, form: FormData): Promise<FormState> {
  const id = idFrom(form);
  const { supabase } = await ctx();
  const typed = String(form.get("confirm") ?? "").trim();
  const { data: space } = await supabase.from("spaces").select("name").eq("id", id).maybeSingle();
  if (!space) return { error: "Space not found." };
  if (typed !== space.name) return { error: `Type "${space.name}" exactly to delete it.` };
  const { data, error } = await supabase.from("spaces").delete().eq("id", id).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Only the owner can delete this Space." };
  revalidatePath("/spaces");
  redirect("/spaces?deleted=1");
}
