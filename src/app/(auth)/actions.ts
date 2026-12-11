"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth/next";
import type { FormState } from "@/components/ui/form";

function friendly(message: string) {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "That email and password don't match. Try again?";
  if (m.includes("already registered") || m.includes("already been registered")) return "There's already an account with that email. Sign in instead?";
  if (m.includes("email not confirmed")) return "Check your inbox and confirm your email first.";
  if (m.includes("password should be")) return "Your password needs at least 8 characters.";
  if (m.includes("rate limit")) return "Too many tries. Wait a minute and try again.";
  if (m.includes("fetch failed") || m.includes("network")) return "Can't reach Hasbia's server right now. Check your connection and try again.";
  return message;
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const next = safeNext(form.get("next"));
  if (!email || !password) return { error: "Enter your email and password.", fields: { email } };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: friendly(error.message), fields: { email } };
  redirect(next);
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const displayName = String(form.get("display_name") ?? "").trim().slice(0, 40);
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const next = safeNext(form.get("next"));
  const fields = { email, display_name: displayName };
  if (!displayName) return { error: "What should your people call you?", fields };
  if (!email.includes("@")) return { error: "That email doesn't look right.", fields };
  if (password.length < 8) return { error: "Your password needs at least 8 characters.", fields };

  const origin = (await headers()).get("origin") ?? "http://localhost:3000";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) return { error: friendly(error.message), fields };
  // Supabase returns a user with no identities when the email is already taken (and confirmations are on).
  if (data.user && data.user.identities?.length === 0) {
    return { error: "There's already an account with that email. Sign in instead?", fields };
  }
  if (!data.session) {
    return { ok: `Almost there! We sent a confirmation link to ${email}. Open it to finish signing up.`, fields };
  }
  redirect(next);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
