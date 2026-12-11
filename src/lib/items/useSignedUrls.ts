"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const cache = new Map<string, { url: string; exp: number }>();

/** Signed URLs (1 hour) for private storage paths, cached across components. */
export function useSignedUrls(paths: string[], seed?: Record<string, string>) {
  const [urls, setUrls] = useState<Record<string, string>>(() => {
    const now = Date.now();
    if (seed) Object.entries(seed).forEach(([p, url]) => cache.set(p, { url, exp: now + 50 * 60_000 }));
    const out: Record<string, string> = {};
    paths.forEach((p) => {
      const c = cache.get(p);
      if (c) out[p] = c.url;
    });
    return out;
  });
  const key = [...new Set(paths)].sort().join("|");

  useEffect(() => {
    const now = Date.now();
    const missing = key
      ? key.split("|").filter((p) => {
          const c = cache.get(p);
          return !c || c.exp < now;
        })
      : [];
    if (!missing.length) {
      const out: Record<string, string> = {};
      key.split("|").forEach((p) => p && cache.get(p) && (out[p] = cache.get(p)!.url));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing from the shared cache
      setUrls(out);
      return;
    }
    let alive = true;
    createClient()
      .storage.from("space-media")
      .createSignedUrls(missing, 60 * 60)
      .then(({ data }) => {
        if (!alive) return;
        const t = Date.now();
        data?.forEach((d) => d.path && d.signedUrl && cache.set(d.path, { url: d.signedUrl, exp: t + 50 * 60_000 }));
        const out: Record<string, string> = {};
        key.split("|").forEach((p) => p && cache.get(p) && (out[p] = cache.get(p)!.url));
        setUrls(out);
      });
    return () => {
      alive = false;
    };
  }, [key]);

  return urls;
}
