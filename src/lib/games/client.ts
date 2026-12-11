"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { getGame, type AnyGame } from "./registry";
import { GameError } from "./types";

export type SessionRow = {
  id: string;
  space_id: string;
  game_key: string;
  status: "lobby" | "active" | "finished" | "abandoned";
  state: unknown;
  version: number;
  revealed_round: number;
  created_by: string;
  created_at: string;
};
export type PlayerRow = { user_id: string; seat: number; score: number };
export type Turn = { id: string; user_id: string; round: number; kind: string; payload: Record<string, unknown>; private: boolean; created_at: string };

const SESSION_COLS = "id, space_id, game_key, status, state, version, revealed_round, created_by, created_at";

/**
 * Live connection to one game session: state, players and turns, kept in sync
 * through Realtime, and `act()` to make a move with a version check.
 */
export function useGameSession(sessionId: string, me: string, onError: (msg: string) => void) {
  const supabase = useMemo(() => createClient(), []);
  const [session, setSession] = useState<SessionRow | null>(null);
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [online, setOnline] = useState<string[]>([]);
  const [connected, setConnected] = useState(false);
  const latest = useRef<SessionRow | null>(null);
  const channel = useRef<RealtimeChannel | null>(null);
  const handlers = useRef(new Map<string, Set<(p: Record<string, unknown>) => void>>());
  const game: AnyGame | undefined = session ? getGame(session.game_key) : undefined;

  const setLatest = useCallback((s: SessionRow) => {
    if (latest.current && latest.current.id === s.id && latest.current.version > s.version) return;
    latest.current = s;
    setSession(s);
  }, []);

  const fetchSession = useCallback(async () => {
    const { data, error } = await supabase.from("game_sessions").select(SESSION_COLS).eq("id", sessionId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("This game doesn't exist any more.");
    latest.current = null;
    setLatest(data as SessionRow);
    return data as SessionRow;
  }, [supabase, sessionId, setLatest]);

  const fetchPlayers = useCallback(async () => {
    const { data } = await supabase.from("game_players").select("user_id, seat, score").eq("session_id", sessionId).order("seat");
    setPlayers((data ?? []) as PlayerRow[]);
  }, [supabase, sessionId]);

  const fetchTurns = useCallback(async () => {
    const { data } = await supabase.from("game_turns").select("id, user_id, round, kind, payload, private, created_at").eq("session_id", sessionId).order("created_at").limit(2000);
    const list = (data ?? []) as Turn[];
    setTurns(list);
    return list;
  }, [supabase, sessionId]);

  useEffect(() => {
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load happens in the browser
    Promise.all([fetchSession(), fetchPlayers(), fetchTurns()]).catch((e) => alive && setLoadError(e instanceof Error ? e.message : "Couldn't load the game"));
    return () => {
      alive = false;
    };
  }, [fetchSession, fetchPlayers, fetchTurns]);

  // Database changes for this session.
  useEffect(() => {
    const db = supabase
      .channel(`game-db:${sessionId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "game_sessions", filter: `id=eq.${sessionId}` }, (p) => {
        const next = p.new as SessionRow;
        const prev = latest.current;
        setLatest(next);
        if (!prev || next.revealed_round !== prev.revealed_round) void fetchTurns();
        if (next.status !== prev?.status) void fetchPlayers();
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "game_sessions" }, (p) => {
        if ((p.old as { id?: string }).id === sessionId) setLoadError("This game was closed.");
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "game_players", filter: `session_id=eq.${sessionId}` }, () => void fetchPlayers())
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "game_players" }, () => void fetchPlayers())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "game_turns", filter: `session_id=eq.${sessionId}` }, (p) => {
        const t = p.new as Turn;
        setTurns((list) => (list.some((x) => x.id === t.id) ? list : [...list, t]));
      })
      .subscribe((s) => {
        setConnected(s === "SUBSCRIBED");
        // Catch up on anything missed while (re)connecting.
        if (s === "SUBSCRIBED") void Promise.all([fetchSession().catch(() => null), fetchPlayers(), fetchTurns()]);
      });
    return () => {
      void supabase.removeChannel(db);
    };
  }, [supabase, sessionId, setLatest, fetchTurns, fetchPlayers, fetchSession]);

  // Members-only live channel: presence plus throwaway messages (drawing strokes, chat).
  const spaceId = session?.space_id;
  useEffect(() => {
    if (!spaceId) return;
    let cancelled = false;
    let ch: RealtimeChannel | null = null;
    void supabase.realtime.setAuth().then(() => {
      if (cancelled) return;
      ch = supabase.channel(`space:${spaceId}:game:${sessionId}`, { config: { private: true, presence: { key: me }, broadcast: { self: false } } });
      ch.on("presence", { event: "sync" }, () => setOnline(Object.keys(ch!.presenceState())))
        .on("broadcast", { event: "*" }, (msg) => {
          handlers.current.get(msg.event)?.forEach((fn) => fn((msg.payload ?? {}) as Record<string, unknown>));
        })
        .subscribe((s) => s === "SUBSCRIBED" && void ch!.track({ at: Date.now() }));
      channel.current = ch;
    });
    return () => {
      cancelled = true;
      if (ch) void supabase.removeChannel(ch);
      channel.current = null;
    };
  }, [supabase, spaceId, sessionId, me]);

  const send = useCallback((event: string, payload: Record<string, unknown>) => {
    void channel.current?.send({ type: "broadcast", event, payload });
  }, []);
  const on = useCallback((event: string, fn: (p: Record<string, unknown>) => void) => {
    const set = handlers.current.get(event) ?? new Set();
    set.add(fn);
    handlers.current.set(event, set);
    return () => {
      set.delete(fn);
    };
  }, []);

  async function writeResult(s: SessionRow, state: unknown) {
    if (!game) return;
    const scores = game.scores(state) as Record<string, number>;
    await Promise.all(Object.entries(scores).map(([uid, score]) => supabase.from("game_players").update({ score }).match({ session_id: s.id, user_id: uid })));
    const best = Math.max(0, ...Object.values(scores));
    const winners = best > 0 ? Object.keys(scores).filter((k) => scores[k] === best) : [];
    const { data } = await supabase
      .from("items")
      .insert({ space_id: s.space_id, author_id: me, kind: "game_result", data: { game_key: game.key, session_id: s.id, scores, winners } as never })
      .select("id")
      .single();
    if (data) await supabase.from("game_sessions").update({ result_item_id: data.id }).eq("id", s.id);
  }

  /**
   * act(): run the move through the game's reducer and save it if nobody moved first.
   * On a conflict, reload and try again on the fresh state. Returns true if saved.
   */
  const act = useCallback(
    async (move: unknown, opts: { quiet?: boolean; reveal?: number; status?: SessionRow["status"]; state?: unknown } = {}) => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const cur = latest.current;
        const g = cur && getGame(cur.game_key);
        if (!cur || !g) return false;
        let next: unknown;
        try {
          next = opts.state !== undefined ? opts.state : g.move(cur.state, move, me, Date.now());
        } catch (e) {
          if (e instanceof GameError) {
            if (!opts.quiet) onError(e.message);
            return false;
          }
          throw e;
        }
        const finished = cur.status === "active" && g.status(next) === "finished";
        // A game that allows rematches inside the session (Tic-Tac-Toe) goes back to active.
        const reopened = cur.status === "finished" && g.status(next) === "active";
        const status = opts.status ?? (finished ? "finished" : reopened ? "active" : null);
        const { data: v, error } = await supabase.rpc("game_apply", {
          sid: cur.id,
          expected_version: cur.version,
          new_state: next as never,
          new_status: status ?? undefined,
          reveal_round: opts.reveal ?? undefined,
        });
        if (error) {
          if (error.message.includes("version_conflict")) {
            await fetchSession();
            continue;
          }
          if (!opts.quiet) onError(error.message);
          return false;
        }
        const saved: SessionRow = { ...cur, state: next, version: v as number, status: status ?? cur.status, revealed_round: Math.max(cur.revealed_round, opts.reveal ?? -1) };
        setLatest(saved);
        if (opts.reveal !== undefined && opts.reveal > cur.revealed_round) await fetchTurns();
        if (finished) await writeResult(saved, next);
        return true;
      }
      if (!opts.quiet) onError("Someone else moved at the same time. Try again.");
      return false;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [supabase, me, onError, fetchSession, fetchTurns, setLatest, game],
  );

  /** Make private turns up to `round` readable by everyone, then return all turns. */
  const reveal = useCallback(
    async (round: number) => {
      const cur = latest.current;
      if (cur && cur.revealed_round < round) {
        const ok = await act(null, { quiet: true, reveal: round, state: cur.state });
        if (!ok) await fetchSession();
      }
      return fetchTurns();
    },
    [act, fetchSession, fetchTurns],
  );

  const addTurn = useCallback(
    async (kind: string, payload: Record<string, unknown>, round: number, isPrivate: boolean) => {
      const { data, error } = await supabase
        .from("game_turns")
        .insert({ session_id: sessionId, user_id: me, kind, payload: payload as never, round, private: isPrivate })
        .select("id, user_id, round, kind, payload, private, created_at")
        .single();
      if (error) throw new Error(error.message);
      setTurns((list) => (list.some((x) => x.id === data.id) ? list : [...list, data as Turn]));
      return data as Turn;
    },
    [supabase, sessionId, me],
  );

  const checkGuess = useCallback(
    async (round: number, guess: string) => {
      const { data, error } = await supabase.rpc("game_check_guess", { sid: sessionId, guess_round: round, guess });
      if (error) throw new Error(error.message);
      return Boolean(data);
    },
    [supabase, sessionId],
  );

  const join = useCallback(async () => {
    const { error } = await supabase.rpc("game_join", { sid: sessionId });
    if (error) onError(error.message);
    await fetchPlayers();
  }, [supabase, sessionId, onError, fetchPlayers]);

  const leave = useCallback(async () => {
    await supabase.from("game_players").delete().match({ session_id: sessionId, user_id: me });
    await fetchPlayers();
  }, [supabase, sessionId, me, fetchPlayers]);

  return { supabase, session, players, turns, game, loadError, online, connected, act, reveal, addTurn, checkGuess, join, leave, send, on, fetchTurns };
}

export type GameConn = ReturnType<typeof useGameSession>;
