"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ComponentType } from "react";
import { Spinner } from "@/components/ui/form";
import { useGameSession } from "@/lib/games/client";
import { newSeed } from "@/lib/games/rng";
import { Face, Panel, Scores, nameOf, type Person, type ViewProps } from "./common";
import { GAME_VIEWS } from "./views";

export function GameRoom({ spaceId, sessionId, me, members }: { spaceId: string; sessionId: string; me: string; members: Person[] }) {
  const router = useRouter();
  const [toast, setToast] = useState<string | null>(null);
  const flash = useCallback((t: string) => {
    setToast(t);
    setTimeout(() => setToast((x) => (x === t ? null : x)), 3500);
  }, []);
  const conn = useGameSession(sessionId, me, flash);
  const { session, players, game } = conn;
  const people = useMemo(() => new Map(members.map((m) => [m.user_id, m])), [members]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  const [starting, setStarting] = useState(false);

  if (conn.loadError) {
    return (
      <Panel className="text-center">
        <p className="text-4xl">🎲</p>
        <p className="font-display mt-2 text-2xl font-semibold">{conn.loadError}</p>
        <Link href={`/s/${spaceId}/play`} className="btn btn-primary mt-4 inline-flex px-5 py-2.5">
          Back to the Playground
        </Link>
      </Panel>
    );
  }
  if (!session || !game) return <div className="h-[60vh] animate-pulse rounded-[24px] bg-white/60" data-testid="game-loading" />;

  const seated = players.map((p) => p.user_id);
  const inGame = seated.includes(me);
  const full = seated.length >= game.maxPlayers;
  const isHost = session.created_by === me || !seated.includes(session.created_by);

  async function start() {
    if (!game) return;
    setStarting(true);
    try {
      let state = game.setup(seated, newSeed());
      // Timed games stamp their clock as they begin.
      if (game.key === "quick_quiz") state = game.move(state, { type: "begin" }, me, Date.now());
      if (game.key === "word_association") state = game.move(state, { type: "start" }, me, Date.now());
      await conn.act(null, { state, status: "active" });
    } catch (e) {
      flash(e instanceof Error ? e.message : "Couldn't start");
    } finally {
      setStarting(false);
    }
  }

  const header = (
    <div className="flex flex-wrap items-center gap-3">
      <Link href={`/s/${spaceId}/play`} className="text-sm font-semibold text-ink-soft hover:text-ink">
        ← Playground
      </Link>
      <h1 className="font-display text-2xl font-semibold">
        {game.emoji} {game.name}
      </h1>
      <span className="ml-auto flex items-center gap-1.5 text-xs font-semibold text-ink-soft" data-testid="game-presence">
        <span className={`h-2 w-2 rounded-full ${conn.connected ? "bg-[#4caf6a]" : "bg-ink-faint"}`} />
        {conn.connected ? `${conn.online.length || 1} here` : "Connecting…"}
      </span>
    </div>
  );

  if (session.status === "lobby") {
    return (
      <div className="space-y-5">
        {header}
        <Panel>
          <p className="text-ink-soft">{game.tagline}</p>
          <p className="mt-1 text-sm text-ink-faint">
            {game.minPlayers === game.maxPlayers ? `${game.minPlayers} players` : `${game.minPlayers} to ${game.maxPlayers} players`}
          </p>
          <h3 className="mt-5 text-sm font-bold">Who&apos;s playing ({seated.length})</h3>
          <ul className="mt-2 flex flex-wrap gap-2" data-testid="lobby-players">
            {players.map((p) => (
              <li key={p.user_id} className="flex items-center gap-2 rounded-full bg-paper py-1 pl-1 pr-3 text-sm font-semibold">
                <Face people={people} id={p.user_id} size={26} /> {nameOf(people, p.user_id, me)}
                {p.user_id === session.created_by && <span className="text-xs text-ink-faint">host</span>}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap gap-2">
            {!inGame && !full && (
              <button onClick={conn.join} className="btn btn-primary px-6 py-3">
                Join game
              </button>
            )}
            {inGame && isHost && (
              <button onClick={start} disabled={starting || seated.length < game.minPlayers} className="btn btn-primary px-6 py-3">
                {starting && <Spinner />} Start game
              </button>
            )}
            {inGame && !isHost && <p className="self-center text-sm text-ink-soft">Waiting for {nameOf(people, session.created_by, me)} to start…</p>}
            {inGame && (
              <button onClick={conn.leave} className="btn btn-ghost px-5 py-3">
                Leave
              </button>
            )}
            {session.created_by === me && (
              <button
                onClick={async () => {
                  await conn.supabase.from("game_sessions").delete().eq("id", session.id);
                  router.push(`/s/${spaceId}/play`);
                }}
                className="btn btn-ghost px-5 py-3 text-rose-deep"
              >
                Cancel game
              </button>
            )}
          </div>
          {inGame && isHost && seated.length < game.minPlayers && <p className="mt-2 text-sm text-ink-faint">Needs {game.minPlayers - seated.length} more to start. Others in your Space see this game on their Playground.</p>}
          {full && !inGame && <p className="mt-2 text-sm text-ink-faint">This game is full.</p>}
        </Panel>
        {toast && <Toast text={toast} />}
      </div>
    );
  }

  const View = GAME_VIEWS[game.key] as ComponentType<ViewProps<unknown>> | undefined;
  const finished = session.status === "finished";
  const scores = game.scores(session.state) as Record<string, number>;
  const best = Math.max(0, ...Object.values(scores));
  const winners = best > 0 ? Object.keys(scores).filter((k) => scores[k] === best) : [];

  return (
    <div className="space-y-5" data-testid="game-room" data-status={session.status}>
      {header}
      {!inGame && <p className="rounded-2xl bg-paper px-4 py-2.5 text-sm text-ink-soft">You&apos;re watching. This game started without you.</p>}
      {finished && (
        <Panel className="text-center" >
          <div data-testid="game-over">
            <p className="text-5xl">🏆</p>
            <p className="font-display mt-2 text-3xl font-semibold">
              {winners.length === 0 ? "Game over" : winners.length === seated.length && seated.length > 1 ? "Everyone ties!" : `${winners.map((w) => nameOf(people, w, me)).join(" & ")} ${winners.length === 1 && winners[0] !== me ? "wins" : "win"}!`}
            </p>
            <div className="mx-auto mt-4 max-w-sm text-left">
              <Scores people={people} scores={scores} me={me} highlight={winners} />
            </div>
            <div className="mt-5 flex justify-center gap-2">
              <PlayAgain spaceId={spaceId} gameKey={game.key} conn={conn} />
              <Link href={`/s/${spaceId}/play`} className="btn btn-ghost px-5 py-3">
                Back to games
              </Link>
            </div>
          </div>
        </Panel>
      )}
      {View ? <View conn={conn} state={session.state} me={me} people={people} now={now} flash={flash} playing={inGame && (!finished || game.key === "tic_tac_toe")} /> : <Panel>Unknown game.</Panel>}
      {toast && <Toast text={toast} />}
    </div>
  );
}

function PlayAgain({ spaceId, gameKey, conn }: { spaceId: string; gameKey: string; conn: ReturnType<typeof useGameSession> }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const id = await createSession(conn.supabase, spaceId, gameKey);
        if (id) router.push(`/s/${spaceId}/play/${id}`);
        else setBusy(false);
      }}
      className="btn btn-primary px-5 py-3"
    >
      {busy && <Spinner />} Play again
    </button>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function createSession(supabase: any, spaceId: string, gameKey: string): Promise<string | null> {
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub as string | undefined;
  if (!uid) return null;
  const { data, error } = await supabase.from("game_sessions").insert({ space_id: spaceId, game_key: gameKey, created_by: uid }).select("id").single();
  if (error || !data) return null;
  await supabase.rpc("game_join", { sid: data.id });
  return data.id as string;
}

function Toast({ text }: { text: string }) {
  return (
    <div role="status" className="fixed inset-x-4 bottom-24 z-[70] mx-auto max-w-sm rounded-2xl bg-ink px-4 py-3 text-center text-sm font-semibold text-white shadow-lift sm:bottom-6">
      {text}
    </div>
  );
}
