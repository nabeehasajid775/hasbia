-- Hasbia 4/5: Playground. One generic engine for every game.
-- state jsonb is owned by a pure TypeScript reducer per game; `version` makes concurrent moves safe.
-- Hidden information (a secret word, answers before a reveal) lives in private game_turns rows.

create table public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  game_key text not null check (game_key ~ '^[a-z_]{2,40}$'),
  status text not null default 'lobby' check (status in ('lobby', 'active', 'finished', 'abandoned')),
  state jsonb not null default '{}'::jsonb,
  version int not null default 0,
  revealed_round int not null default -1, -- private turns with round <= this are visible to everyone
  created_by uuid not null references public.profiles (id) on delete cascade,
  result_item_id uuid references public.items (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index game_sessions_space_idx on public.game_sessions (space_id, created_at desc);

create table public.game_players (
  session_id uuid not null references public.game_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  seat int not null,
  score int not null default 0,
  joined_at timestamptz not null default now(),
  primary key (session_id, user_id),
  unique (session_id, seat)
);

create table public.game_turns (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  round int not null default 0,
  kind text not null default 'move' check (kind ~ '^[a-z_]{2,32}$'), -- move, answer, secret, guess, drawing, line ...
  payload jsonb not null default '{}'::jsonb,
  private boolean not null default false,
  created_at timestamptz not null default now()
);
create index game_turns_session_idx on public.game_turns (session_id, round, created_at);

create function public.game_space(sid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select space_id from public.game_sessions where id = sid;
$$;

create function public.is_game_player(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.game_players where session_id = sid and user_id = auth.uid());
$$;

-- Save a new state if nobody else moved first. Returns the new version.
create function public.game_apply(sid uuid, expected_version int, new_state jsonb, new_status text default null,
                                  reveal_round int default null)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  v int;
begin
  if not public.is_space_member(public.game_space(sid)) then raise exception 'not a member'; end if;
  update public.game_sessions
     set state = new_state,
         status = coalesce(new_status, status),
         revealed_round = greatest(revealed_round, coalesce(reveal_round, revealed_round)),
         version = version + 1,
         updated_at = now()
   where id = sid and version = expected_version
  returning version into v;
  if v is null then raise exception 'version_conflict'; end if;
  return v;
end;
$$;

-- Join a game: takes the next free seat.
create function public.game_join(sid uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  s int;
begin
  if not public.is_space_member(public.game_space(sid)) then raise exception 'not a member'; end if;
  select seat into s from public.game_players where session_id = sid and user_id = auth.uid();
  if s is not null then return s; end if;
  perform 1 from public.game_sessions where id = sid for update;
  select coalesce(max(seat) + 1, 0) into s from public.game_players where session_id = sid;
  insert into public.game_players (session_id, user_id, seat) values (sid, auth.uid(), s);
  return s;
end;
$$;

-- Check a guess against the round's secret without revealing it.
create function public.game_check_guess(sid uuid, guess_round int, guess text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  secret text;
begin
  if not public.is_game_player(sid) then raise exception 'not a player'; end if;
  select payload ->> 'answer' into secret from public.game_turns
   where session_id = sid and round = guess_round and kind = 'secret'
   order by created_at desc limit 1;
  if secret is null then return false; end if;
  return lower(regexp_replace(trim(guess), '[^a-zA-Z0-9]+', '', 'g'))
       = lower(regexp_replace(trim(secret), '[^a-zA-Z0-9]+', '', 'g'));
end;
$$;

create trigger games_touch before update on public.game_sessions for each row execute function public.touch_updated_at();

alter table public.game_sessions enable row level security;
alter table public.game_players enable row level security;
alter table public.game_turns enable row level security;

create policy "games: members read" on public.game_sessions for select using (public.is_space_member(space_id));
create policy "games: members start" on public.game_sessions for insert
  with check (created_by = auth.uid() and public.is_space_member(space_id));
-- State changes go through game_apply(); direct updates only for the result link.
create policy "games: members update" on public.game_sessions for update using (public.is_space_member(space_id));
create policy "games: creator deletes" on public.game_sessions for delete using (created_by = auth.uid());

create policy "players: members read" on public.game_players for select
  using (public.is_space_member(public.game_space(session_id)));
create policy "players: leave" on public.game_players for delete using (user_id = auth.uid());
-- Scores are written by the client that applies the scoring move.
create policy "players: members score" on public.game_players for update
  using (public.is_space_member(public.game_space(session_id)));

create policy "turns: public, own, or revealed" on public.game_turns for select using (
  public.is_space_member(public.game_space(session_id))
  and (
    not private
    or user_id = auth.uid()
    or round <= (select g.revealed_round from public.game_sessions g where g.id = session_id)
  )
);
create policy "turns: players add" on public.game_turns for insert
  with check (user_id = auth.uid() and public.is_game_player(session_id));
