"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";
import { THEME_KEYS, VIBE_KEYS, VIBES, type ThemeKey, type Vibe } from "@/lib/spaces/meta";
import type { FormState } from "@/components/ui/form";

export async function createSpace(_: FormState, form: FormData): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/spaces");
  const name = String(form.get("name") ?? "").trim();
  const vibe = String(form.get("vibe") ?? "") as Vibe;
  const size = String(form.get("size") ?? "");
  const fields = { name, vibe, size };
  if (!name) return { error: "Give your Space a name.", fields };
  if (name.length > 60) return { error: "Keep the name under 60 characters.", fields };
  if (!VIBE_KEYS.includes(vibe)) return { error: "Pick who this Space is for.", fields };
  if (size !== "duo" && size !== "group") return { error: "Pick duo or group.", fields };

  const themeIn = String(form.get("theme") ?? "") as ThemeKey;
  const theme = THEME_KEYS.includes(themeIn) ? themeIn : VIBES[vibe].defaultTheme;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("spaces")
    .insert({ name, vibe, size, theme, created_by: user.id })
    .select("id")
    .single();
  if (error || !data) return { error: `Couldn't create the Space: ${error?.message ?? "unknown error"}`, fields };
  redirect(`/s/${data.id}?welcome=1`);
}
