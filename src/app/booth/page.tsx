import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { PhotoboothClient } from "@/components/booth/ClientOnly";

export const metadata: Metadata = {
  title: "Photobooth",
  description: "Take photo strips in your browser with countdowns, filters, frames and stickers.",
};

export default function BoothPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <PhotoboothClient />
      </main>
    </>
  );
}
