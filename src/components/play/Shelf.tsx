"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Spinner } from "@/components/ui/form";
import { createClient } from "@/lib/supabase/client";
import { GAMES, getGame } from "@/lib/games/registry";
import { Face, nameOf, type Person } from "./common";
import { createSession } from "./GameRoom";
import { GAME_VIEWS } from "./views";

type Row = { id: string; game_key: string; status: string; created_by: string; created_at: string; updated_at: string; game_players: { user_id: string; score: number }[] };

const TINTS = ["bg-rose-soft", "bg-butter/60", "bg-sage/45", "bg-lilac/45", "bg-apricot/40"];

export function Shelf({ spaceId, me, members }: { spaceId: string; me: string; members: Person[] }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const people = useMemo(() => new Map(members.map((m) => [m.user_id, m])), [members]);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("game_sessions")
      .select("id, game_key, status, created_by, created_at, updated_at, game_players(user_id, score)")
      .eq("space_id", spaceId)
      .order("updated_at", { ascending: false })
      .limit(40);
    if (error) setErr(error.message);
    else setRows(data as Row[]);
  }, [supabase, spaceId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load happens in the browser
    void load();
    const ch = supabase
      .channel(`play-shelf:${spaceId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "game_sessions", filter: `space_id=eq.${spaceId}` }, () => void load())
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "game_sessions" }, () => void load())
      .on("postgres_changes", { event: "*", schema: "public", table: "game_players" }, () => void load())
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [supabase, spaceId, load]);

  async function start(key: string) {
    setBusy(key);
    setErr(null);
    const id = await createSession(supabase, spaceId, key);
    if (id) router.push(`/s/${spaceId}/play/${id}`);
    else {
      setErr("Couldn't start that game. Check your connection and try again.");
      setBusy(null);
    }
  }

  const live = (rows ?? []).filter((r) => r.status === "lobby" || r.status === "active");
  const done = (rows ?? []).filter((r) => r.status === "finished").slice(0, 8);
  const games = GAMES.filter((g) => GAME_VIEWS[g.key]);

  return (
    <div className="space-y-8 pb-10">
      {live.length > 0 && (
        <section>
          <h2 className="font-display text-xl font-semibold">Happening now</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="live-games">
            {live.map((r) => {
              const g = getGame(r.game_key);
              const mine = r.game_players.some((p) => p.user_id === me);
              return (
                <li key={r.id}>
                  <Link href={`/s/${spaceId}/play/${r.id}`} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-paper transition hover:-translate-y-0.5 hover:shadow-lift">
                    <span className="text-3xl">{g?.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">{g?.name}</span>
                      <span className="mt-1 flex items-center gap-1">
                        {r.game_players.map((p) => (
                          <Face key={p.user_id} people={people} id={p.user_id} size={20} />
                        ))}
                        <span className="ml-1 text-xs text-ink-soft">{r.status === "lobby" ? `waiting · ${nameOf(people, r.created_by, me)} hosting` : "playing"}</span>
                      </span>
                    </span>
                    <span className="rounded-full bg-rose px-3 py-1 text-xs font-bold text-white">{mine ? "Open" : r.status === "lobby" ? "Join" : "Watch"}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section>
        <h2 className="font-display text-xl font-semibold">Pick a game</h2>
        {err && <p role="alert" className="mt-2 rounded-2xl bg-rose-soft/70 px-4 py-2.5 text-sm font-semibold text-rose-deep">{err}</p>}
        <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="game-shelf">
          {games.map((g, i) => (
            <li key={g.key} className="flex flex-col rounded-[24px] bg-white p-5 shadow-paper">
              <span className={`grid h-14 w-14 place-items-center rounded-2xl text-3xl ${TINTS[i % TINTS.length]}`}>{g.emoji}</span>
              <h3 className="font-display mt-3 text-xl font-semibold">{g.name}</h3>
              <p className="mt-1 flex-1 text-sm text-ink-soft">{g.tagline}</p>
              <p className="mt-2 text-xs font-semibold text-ink-faint">{g.minPlayers === g.maxPlayers ? `${g.minPlayers} players` : `${g.minPlayers}–${g.maxPlayers} players`}</p>
              <button onClick={() => start(g.key)} disabled={Boolean(busy)} className="btn btn-primary mt-4 py-2.5" aria-label={`Start ${g.name}`}>
                {busy === g.key ? <Spinner /> : "Start"}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {done.length > 0 && (
        <section>
          <h2 className="font-display text-xl font-semibold">Recent games</h2>
          <ul className="mt-3 space-y-2" data-testid="recent-games">
            {done.map((r) => {
              const g = getGame(r.game_key);
              const best = Math.max(0, ...r.game_players.map((p) => p.score));
              const winners = best > 0 ? r.game_players.filter((p) => p.score === best) : [];
              return (
                <li key={r.id}>
                  <Link href={`/s/${spaceId}/play/${r.id}`} className="flex items-center gap-3 rounded-2xl bg-white/80 px-4 py-3 shadow-paper hover:bg-white">
                    <span className="text-2xl">{g?.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold">{g?.name}</span>
                      <span className="block text-xs text-ink-soft">
                        {winners.length ? `🏆 ${winners.map((w) => nameOf(people, w.user_id, me)).join(" & ")}` : "No winner"} · {new Date(r.updated_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {rows === null && !err && <div className="h-40 animate-pulse rounded-[24px] bg-white/60" />}
    </div>
  );
}
