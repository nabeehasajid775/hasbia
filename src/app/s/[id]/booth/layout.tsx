import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { BoothTabs } from "./BoothTabs";

export default function BoothLayout({ children, params }: LayoutProps<"/s/[id]/booth">) {
  return (
    <>
      <Suspense fallback={<div className="mb-4 h-9 w-72 animate-pulse rounded-full bg-white/60" />}>
        <Tabs params={params} />
      </Suspense>
      {children}
    </>
  );
}

async function Tabs({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { count } = await supabase.from("items").select("id", { count: "exact", head: true }).eq("space_id", id).eq("kind", "strip");
  return <BoothTabs spaceId={id} count={count ?? 0} />;
}
