-- Hasbia 1/5: accounts, Spaces, members, invites.
-- A Space is a private world for a duo (2 people) or a group (up to 12).

-- ---------- Profiles ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),
  avatar_path text,
  color text not null default '#f25c78' check (color ~ '^#[0-9a-fA-F]{6}$'),
  bio text not null default '' check (char_length(bio) <= 160),
  created_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(coalesce(new.email, ''), '@', 1), ''), 40)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Spaces ----------
create table public.spaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  vibe text not null default 'besties'
    check (vibe in ('couple', 'besties', 'long_distance', 'siblings', 'family', 'crew')),
  size text not null default 'duo' check (size in ('duo', 'group')),
  theme text not null default 'cream' check (char_length(theme) <= 32),
  cover_path text,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.space_members (
  space_id uuid not null references public.spaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  nickname text check (char_length(nickname) <= 40),
  joined_at timestamptz not null default now(),
  primary key (space_id, user_id)
);
create index space_members_user_idx on public.space_members (user_id);

create table public.space_invites (
  code text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16),
  space_id uuid not null references public.spaces (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '14 days',
  max_uses int not null default 10 check (max_uses between 1 and 50),
  uses int not null default 0,
  created_at timestamptz not null default now()
);
create index space_invites_space_idx on public.space_invites (space_id);

-- ---------- Helpers (security definer so policies don't recurse) ----------
create function public.try_uuid(v text) returns uuid
language plpgsql immutable as $$
begin
  return v::uuid;
exception when others then
  return null;
end;
$$;

create function public.is_space_member(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.space_members m where m.space_id = sid and m.user_id = auth.uid());
$$;

create function public.is_space_owner(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.space_members m where m.space_id = sid and m.user_id = auth.uid() and m.role = 'owner'
  );
$$;

create function public.shares_space_with(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.space_members a join public.space_members b on a.space_id = b.space_id
    where a.user_id = auth.uid() and b.user_id = other
  );
$$;

-- True only while a brand-new Space has no member rows yet (lets INSERT ... RETURNING see it).
create function public.space_is_unclaimed(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.space_members m where m.space_id = sid);
$$;

create function public.space_member_limit(sz text) returns int
language sql immutable as $$ select case when sz = 'duo' then 2 else 12 end $$;

-- Creator becomes owner.
create function public.handle_new_space() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.space_members (space_id, user_id, role) values (new.id, new.created_by, 'owner');
  return new;
end;
$$;
create trigger on_space_created after insert on public.spaces
  for each row execute function public.handle_new_space();

-- A group with 3+ members can't be switched to a duo.
create function public.guard_space_size() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.space_members where space_id = new.id) > public.space_member_limit(new.size) then
    raise exception 'this space has too many members for that size';
  end if;
  return new;
end;
$$;
create trigger space_size_guard before update of size on public.spaces
  for each row execute function public.guard_space_size();

-- What someone sees on an invite link before joining.
create function public.invite_preview(invite_code text)
returns table (space_id uuid, name text, vibe text, size text, member_count int, valid boolean, already_member boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.vibe, s.size,
    (select count(*)::int from public.space_members m where m.space_id = s.id),
    (i.expires_at > now() and i.uses < i.max_uses
      and (select count(*) from public.space_members m where m.space_id = s.id) < public.space_member_limit(s.size)),
    exists (select 1 from public.space_members m where m.space_id = s.id and m.user_id = auth.uid())
  from public.space_invites i join public.spaces s on s.id = i.space_id
  where i.code = invite_code;
$$;

create function public.join_space(invite_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  inv public.space_invites;
  sp public.spaces;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into inv from public.space_invites where code = invite_code for update;
  if not found or inv.expires_at < now() or inv.uses >= inv.max_uses then
    raise exception 'this invite link is invalid or has expired';
  end if;
  select * into sp from public.spaces where id = inv.space_id for update;
  if exists (select 1 from public.space_members where space_id = sp.id and user_id = auth.uid()) then
    return sp.id;
  end if;
  if (select count(*) from public.space_members where space_id = sp.id) >= public.space_member_limit(sp.size) then
    raise exception 'this space is full';
  end if;
  insert into public.space_members (space_id, user_id) values (sp.id, auth.uid());
  update public.space_invites set uses = uses + 1 where code = invite_code;
  return sp.id;
end;
$$;

-- Leave a Space. Ownership passes to the longest-standing member; the last person out deletes it.
create function public.leave_space(sid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  was_owner boolean;
  heir uuid;
begin
  select role = 'owner' into was_owner from public.space_members where space_id = sid and user_id = auth.uid();
  if was_owner is null then raise exception 'not a member of this space'; end if;
  delete from public.space_members where space_id = sid and user_id = auth.uid();
  select user_id into heir from public.space_members where space_id = sid order by joined_at limit 1;
  if heir is null then
    delete from public.spaces where id = sid;
  elsif was_owner then
    update public.space_members set role = 'owner' where space_id = sid and user_id = heir;
  end if;
end;
$$;

-- Members may only change their own nickname (not their role).
create function public.guard_member_update() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' and (new.role <> old.role or new.space_id <> old.space_id or new.user_id <> old.user_id) then
    raise exception 'only the nickname can be changed here';
  end if;
  return new;
end;
$$;
create trigger member_update_guard before update on public.space_members
  for each row execute function public.guard_member_update();

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.spaces enable row level security;
alter table public.space_members enable row level security;
alter table public.space_invites enable row level security;

create policy "profiles: self and space-mates" on public.profiles for select
  using (id = auth.uid() or public.shares_space_with(id));
create policy "profiles: update self" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "spaces: members read" on public.spaces for select
  using (public.is_space_member(id) or (created_by = auth.uid() and public.space_is_unclaimed(id)));
create policy "spaces: create" on public.spaces for insert to authenticated with check (created_by = auth.uid());
create policy "spaces: owner updates" on public.spaces for update using (public.is_space_owner(id));
create policy "spaces: owner deletes" on public.spaces for delete using (public.is_space_owner(id));

create policy "members: read" on public.space_members for select using (public.is_space_member(space_id));
create policy "members: owner removes others" on public.space_members for delete
  using (public.is_space_owner(space_id) and user_id <> auth.uid());
create policy "members: edit own nickname" on public.space_members for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "invites: members read" on public.space_invites for select using (public.is_space_member(space_id));
create policy "invites: members create" on public.space_invites for insert
  with check (created_by = auth.uid() and public.is_space_member(space_id));
create policy "invites: members revoke" on public.space_invites for delete using (public.is_space_member(space_id));
