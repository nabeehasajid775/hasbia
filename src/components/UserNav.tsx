import Link from "next/link";
import { getMyProfile } from "@/lib/auth/session";
import { supabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { signAvatars } from "@/lib/spaces/queries";
import { Avatar } from "./ui/Avatar";

const linkCls = "rounded-full px-3 py-2 text-ink-soft transition hover:bg-white hover:text-ink";

export async function UserNav() {
  if (!supabaseConfigured()) {
    return (
      <Link href="/booth/collection" className={linkCls}>
        My strips
      </Link>
    );
  }
  const me = await getMyProfile();
  if (!me) {
    return (
      <>
        <Link href="/login" className={linkCls}>
          Sign in
        </Link>
        <Link href="/signup" className="btn btn-primary px-4 py-2 text-sm">
          Get started
        </Link>
      </>
    );
  }
  const sign = await signAvatars(await createClient(), [me.avatar_path]);
  return (
    <>
      <Link href="/spaces" className={linkCls}>
        Your Spaces
      </Link>
      <Link href="/me" className="ml-1 rounded-full transition hover:scale-105" aria-label="Your profile">
        <Avatar person={{ ...me, avatar_url: sign(me.avatar_path) }} size={36} />
      </Link>
    </>
  );
}
