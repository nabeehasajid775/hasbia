import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";

export type SpaceRow = {
  id: string;
  name: string;
  vibe: string;
  size: string;
  theme: string;
  created_by: string;
  created_at: string;
};

export type Member = {
  user_id: string;
  role: "owner" | "member";
  nickname: string | null;
  joined_at: string;
  display_name: string;
  color: string;
  avatar_url: string | null;
};

/** Signed URLs for avatar paths (private bucket). Missing or unreadable paths map to null. */
export async function signAvatars(supabase: ServerSupabase, paths: (string | null)[]) {
  const wanted = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  const map = new Map<string, string>();
  if (wanted.length) {
    const { data } = await supabase.storage.from("space-media").createSignedUrls(wanted, 60 * 60);
    data?.forEach((d) => d.path && d.signedUrl && map.set(d.path, d.signedUrl));
  }
  return (p: string | null) => (p ? (map.get(p) ?? null) : null);
}

/** All Spaces the user belongs to, newest activity first, with a few member faces each. */
export async function listMySpaces(supabase: ServerSupabase, userId: string) {
  const { data: rows, error } = await supabase
    .from("space_members")
    .select("role, joined_at, spaces!inner(id, name, vibe, size, theme, created_by, created_at)")
    .eq("user_id", userId)
    .order("joined_at", { ascending: false });
  if (error) throw new Error(error.message);
  const spaces = (rows ?? []).map((r) => ({ ...(r.spaces as unknown as SpaceRow), myRole: r.role as "owner" | "member" }));
  if (!spaces.length) return [];

  const { data: mem, error: memErr } = await supabase
    .from("space_members")
    .select("space_id, user_id, joined_at, profiles!inner(display_name, color, avatar_path)")
    .in("space_id", spaces.map((s) => s.id))
    .order("joined_at");
  if (memErr) throw new Error(memErr.message);
  const sign = await signAvatars(supabase, (mem ?? []).map((m) => (m.profiles as unknown as { avatar_path: string | null }).avatar_path));

  return spaces.map((s) => {
    const members = (mem ?? [])
      .filter((m) => m.space_id === s.id)
      .map((m) => {
        const p = m.profiles as unknown as { display_name: string; color: string; avatar_path: string | null };
        return { user_id: m.user_id, display_name: p.display_name, color: p.color, avatar_url: sign(p.avatar_path) };
      });
    return { ...s, members };
  });
}

/** One Space with its members, or null if it doesn't exist or the user isn't a member (RLS hides it). */
export async function getSpace(supabase: ServerSupabase, spaceId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(spaceId)) return null;
  const { data: space, error } = await supabase
    .from("spaces")
    .select("id, name, vibe, size, theme, created_by, created_at")
    .eq("id", spaceId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!space) return null;

  const { data: rows, error: memErr } = await supabase
    .from("space_members")
    .select("user_id, role, nickname, joined_at, profiles!inner(display_name, color, avatar_path)")
    .eq("space_id", spaceId)
    .order("joined_at");
  if (memErr) throw new Error(memErr.message);
  const sign = await signAvatars(supabase, (rows ?? []).map((r) => (r.profiles as unknown as { avatar_path: string | null }).avatar_path));
  const members: Member[] = (rows ?? []).map((r) => {
    const p = r.profiles as unknown as { display_name: string; color: string; avatar_path: string | null };
    return {
      user_id: r.user_id,
      role: r.role as Member["role"],
      nickname: r.nickname,
      joined_at: r.joined_at,
      display_name: p.display_name,
      color: p.color,
      avatar_url: sign(p.avatar_path),
    };
  });
  return { space: space as SpaceRow, members };
}
