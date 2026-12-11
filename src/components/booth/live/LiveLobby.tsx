"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Advert = { session: string; host: string; count: number };

/** Hosts announce their live booth on the Space's lobby channel (members only). */
export function useLobbyAdvert(spaceId: string, advert: Advert | null) {
  const supabase = useMemo(() => createClient(), []);
  const key = advert ? `${advert.session}|${advert.host}|${advert.count}` : "";
  useEffect(() => {
    if (!key) return;
    const [session, host, count] = key.split("|");
    let ch: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    void supabase.realtime.setAuth().then(() => {
      if (cancelled) return;
      ch = supabase.channel(`space:${spaceId}:lobby`, { config: { private: true, presence: { key: session } } });
      ch.subscribe((s) => s === "SUBSCRIBED" && ch!.track({ session, host, count: Number(count), at: Date.now() }));
    });
    return () => {
      cancelled = true;
      if (ch) void supabase.removeChannel(ch);
    };
  }, [supabase, spaceId, key]);
}

/** On the Booth page: start a live booth, or join one someone in the Space has open. */
export function LiveLobby({ spaceId }: { spaceId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [live, setLive] = useState<Advert[]>([]);
  const [newSession] = useState(() => crypto.randomUUID().slice(0, 12));
  useEffect(() => {
    let ch: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    void supabase.realtime.setAuth().then(() => {
      if (cancelled) return;
      ch = supabase.channel(`space:${spaceId}:lobby`, { config: { private: true } });
      ch.on("presence", { event: "sync" }, () => {
        const state = ch!.presenceState<Advert>();
        setLive(Object.values(state).map((m) => m[0]).filter((a) => a?.session));
      }).subscribe();
    });
    return () => {
      cancelled = true;
      if (ch) void supabase.removeChannel(ch);
    };
  }, [supabase, spaceId]);

  return (
    <section className="mx-5 mb-6 rounded-[24px] bg-white/80 p-4 shadow-paper sm:mx-8 sm:p-5" data-testid="live-lobby">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold">🎥 Live booth</h2>
          <p className="text-sm text-ink-soft">Take photos together from different places, with a shared countdown.</p>
        </div>
        <Link href={`/s/${spaceId}/booth/live/${newSession}`} className="btn btn-primary px-5 py-2.5 text-sm">
          Start a live booth
        </Link>
      </div>
      {live.length > 0 && (
        <ul className="mt-3 space-y-2">
          {live.map((a) => (
            <li key={a.session} className="flex items-center justify-between gap-3 rounded-2xl bg-rose-soft/50 px-4 py-2.5">
              <span className="text-sm font-semibold">
                <span className="mr-2 inline-block h-2 w-2 animate-pulse rounded-full bg-rose" />
                {a.host}&apos;s live booth · {a.count} {a.count === 1 ? "person" : "people"}
              </span>
              <Link href={`/s/${spaceId}/booth/live/${a.session}`} className="btn btn-ghost px-4 py-1.5 text-sm">
                Join
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
