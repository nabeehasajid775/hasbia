-- Hasbia 2/5: everything people make in a Space (Room + Memories).
-- Every creation is an `items` row: kind + jsonb data (validated by Zod in the app).
-- Kinds: photo, strip, note, doodle, sticker, letter, capsule, capsule_entry, bucket, game_result, creature

create table public.items (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind ~ '^[a-z_]{2,32}$'),
  data jsonb not null default '{}'::jsonb,
  schema_version int not null default 1,
  parent_id uuid references public.items (id) on delete cascade, -- e.g. an entry inside a time capsule
  audience uuid[], -- null = every member; otherwise only these members (and the author)
  unlock_at timestamptz, -- sealed for everyone but the author until this moment
  wall jsonb, -- {x, y, rotation, z} when placed on the Room wall
  pinned_at timestamptz,
  happened_on date, -- for the timeline: when the memory happened (defaults to created day)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index items_space_created_idx on public.items (space_id, created_at desc);
create index items_space_kind_idx on public.items (space_id, kind);
create index items_parent_idx on public.items (parent_id);

-- Can the current user see this item? Security definer so it can look at the parent row without RLS recursion.
create function public.can_see_item(iid uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  it public.items;
  parent_unlock timestamptz;
begin
  select * into it from public.items where id = iid;
  if not found or not public.is_space_member(it.space_id) then return false; end if;
  if it.author_id = auth.uid() then return true; end if;
  if it.unlock_at is not null and it.unlock_at > now() then return false; end if;
  if it.audience is not null and not (auth.uid() = any (it.audience)) then return false; end if;
  if it.parent_id is not null then
    select unlock_at into parent_unlock from public.items where id = it.parent_id;
    if parent_unlock is not null and parent_unlock > now() then return false; end if;
  end if;
  return true;
end;
$$;

-- Row-level version used by the items policies (works for rows being inserted, too).
create function public.parent_open(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select pid is null or coalesce((select unlock_at is null or unlock_at <= now() from public.items where id = pid), false);
$$;

create function public.item_row_visible(sid uuid, author uuid, unlock timestamptz, aud uuid[], pid uuid) returns boolean
language sql stable as $$
  select public.is_space_member(sid) and (
    author = auth.uid()
    or ((unlock is null or unlock <= now())
        and (aud is null or auth.uid() = any (aud))
        and public.parent_open(pid))
  );
$$;

-- Non-authors may only rearrange (wall position, pin) and, for shared lists, update `data`.
create function public.guard_item_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if old.author_id = auth.uid() then
    if new.author_id <> old.author_id or new.space_id <> old.space_id then
      raise exception 'items cannot move between authors or spaces';
    end if;
    return new;
  end if;
  if new.author_id <> old.author_id or new.space_id <> old.space_id or new.kind <> old.kind
     or new.parent_id is distinct from old.parent_id or new.audience is distinct from old.audience
     or new.unlock_at is distinct from old.unlock_at
     or (new.data <> old.data and old.kind not in ('bucket')) then
    raise exception 'only the author can change this';
  end if;
  return new;
end;
$$;
create trigger item_update_guard before update on public.items
  for each row execute function public.guard_item_update();

-- Default happened_on to the creation day.
create function public.default_happened_on() returns trigger language plpgsql as $$
begin
  if new.happened_on is null then new.happened_on := (new.created_at at time zone 'utc')::date; end if;
  return new;
end;
$$;
create trigger item_happened_on before insert on public.items
  for each row execute function public.default_happened_on();

-- Capsule entries must live in the same Space as their capsule, and can only be added before it opens.
create function public.guard_item_parent() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.items;
begin
  if new.parent_id is null then return new; end if;
  select * into p from public.items where id = new.parent_id;
  if p.space_id <> new.space_id then raise exception 'parent is in another space'; end if;
  if p.kind = 'capsule' and p.unlock_at is not null and p.unlock_at <= now() then
    raise exception 'this time capsule is already open';
  end if;
  return new;
end;
$$;
create trigger item_parent_guard before insert on public.items
  for each row execute function public.guard_item_parent();

-- ---------- Files ----------
create table public.media (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  item_id uuid references public.items (id) on delete set null,
  path text not null unique, -- spaces/<space_id>/<file> in the "space-media" bucket
  mime text not null,
  width int,
  height int,
  bytes int,
  created_at timestamptz not null default now()
);
create index media_item_idx on public.media (item_id);
create index media_space_idx on public.media (space_id, created_at desc);

-- ---------- Comments and reactions ----------
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items (id) on delete cascade,
  space_id uuid not null references public.spaces (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index comments_item_idx on public.comments (item_id, created_at);

create table public.reactions (
  item_id uuid not null references public.items (id) on delete cascade,
  space_id uuid not null references public.spaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (item_id, user_id, emoji)
);

-- Keep comments/reactions in the item's Space (space_id is stored for Realtime filters).
create function public.guard_child_space() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select space_id from public.items where id = new.item_id) is distinct from new.space_id then
    raise exception 'space mismatch';
  end if;
  return new;
end;
$$;
create trigger comment_space_guard before insert on public.comments for each row execute function public.guard_child_space();
create trigger reaction_space_guard before insert on public.reactions for each row execute function public.guard_child_space();

-- ---------- RLS ----------
alter table public.items enable row level security;
alter table public.media enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;

create policy "items: visible" on public.items for select
  using (public.item_row_visible(space_id, author_id, unlock_at, audience, parent_id));
create policy "items: members create" on public.items for insert
  with check (author_id = auth.uid() and public.is_space_member(space_id));
create policy "items: members update visible" on public.items for update
  using (public.item_row_visible(space_id, author_id, unlock_at, audience, parent_id));
create policy "items: author or owner deletes" on public.items for delete
  using (author_id = auth.uid() or public.is_space_owner(space_id));

create policy "media: members read" on public.media for select using (public.is_space_member(space_id));
create policy "media: members add" on public.media for insert
  with check (owner_id = auth.uid() and public.is_space_member(space_id));
create policy "media: owner of file or space deletes" on public.media for delete
  using (owner_id = auth.uid() or public.is_space_owner(space_id));
create policy "media: link to item" on public.media for update using (owner_id = auth.uid());

create policy "comments: read" on public.comments for select using (public.can_see_item(item_id));
create policy "comments: write" on public.comments for insert
  with check (author_id = auth.uid() and public.can_see_item(item_id));
create policy "comments: author deletes" on public.comments for delete using (author_id = auth.uid());

create policy "reactions: read" on public.reactions for select using (public.can_see_item(item_id));
create policy "reactions: add" on public.reactions for insert
  with check (user_id = auth.uid() and public.can_see_item(item_id));
create policy "reactions: remove own" on public.reactions for delete using (user_id = auth.uid());
