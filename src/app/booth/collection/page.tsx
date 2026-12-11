import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { CollectionClient } from "@/components/booth/ClientOnly";

export const metadata: Metadata = { title: "My strips" };

export default function CollectionPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <CollectionClient />
      </main>
    </>
  );
}
