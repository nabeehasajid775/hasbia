"use client";

import { useEffect, useState } from "react";

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

/** Live countdown to `to`. Renders nothing on the server to avoid a clock mismatch. */
export function Countdown({ to, big = false }: { to: Date; big?: boolean }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the clock only exists in the browser
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (now === null) return <span className="inline-block h-8 w-40 animate-pulse rounded-full bg-white/50" />;
  const ms = to.getTime() - now;
  if (ms <= 0) return <span className={`font-display font-semibold ${big ? "text-3xl" : ""}`}>It&apos;s happening! 🎉</span>;
  const p = parts(ms);
  const cells = p.d > 0 ? [[p.d, p.d === 1 ? "day" : "days"], [p.h, "hrs"], [p.m, "min"], [p.s, "sec"]] : [[p.h, "hrs"], [p.m, "min"], [p.s, "sec"]];
  if (!big) return <span data-testid="countdown-small">{p.d > 0 ? `in ${p.d}d ${p.h}h` : p.h > 0 ? `in ${p.h}h ${p.m}m` : `in ${p.m}m ${p.s}s`}</span>;
  return (
    <span className="flex flex-wrap gap-2" data-testid="countdown">
      {cells.map(([v, l]) => (
        <span key={l} className="min-w-[58px] rounded-2xl bg-white/80 px-3 py-2 text-center shadow-paper">
          <span className="font-display block text-3xl font-semibold tabular-nums">{v}</span>
          <span className="block text-[11px] font-bold uppercase tracking-wider text-ink-faint">{l}</span>
        </span>
      ))}
    </span>
  );
}
