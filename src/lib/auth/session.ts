import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Profile = {
  id: string;
  display_name: string;
  avatar_path: string | null;
  color: string;
  bio: string;
};

/** The signed-in user's id and email, or null. Verifies the session token. */
export async function getSessionUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return { id: data.claims.sub as string, email: (data.claims.email as string | undefined) ?? "" };
}

/** Use in pages that need a user. proxy.ts already redirects, this is the second line of defence. */
export async function requireUser(next?: string) {
  const user = await getSessionUser();
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  return user;
}

export async function getMyProfile(): Promise<(Profile & { email: string }) | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_path, color, bio")
    .eq("id", user.id)
    .single();
  if (!data) return null;
  return { ...data, email: user.email };
}
