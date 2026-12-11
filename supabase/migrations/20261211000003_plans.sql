-- Hasbia 3/5: Plans. Anything with a date: date nights, hangouts, birthdays, anniversaries.
-- Bucket-list entries are `items` of kind 'bucket'; activity ideas are curated in the app.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  kind text not null default 'hangout'
    check (kind in ('date_night', 'hangout', 'call', 'trip', 'birthday', 'anniversary', 'occasion', 'other')),
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  repeat_yearly boolean not null default false, -- birthdays, anniversaries
  plan jsonb not null default '{}'::jsonb, -- {location, notes, checklist:[{text, done}], idea_id, link}
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create index events_space_start_idx on public.events (space_id, starts_at);

create function public.touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger events_touch before update on public.events for each row execute function public.touch_updated_at();

alter table public.events enable row level security;
create policy "events: members read" on public.events for select using (public.is_space_member(space_id));
create policy "events: members add" on public.events for insert
  with check (created_by = auth.uid() and public.is_space_member(space_id));
-- Plans are shared: any member can edit, tick a checklist or mark one done.
create policy "events: members edit" on public.events for update
  using (public.is_space_member(space_id)) with check (public.is_space_member(space_id));
create policy "events: creator or owner deletes" on public.events for delete
  using (created_by = auth.uid() or public.is_space_owner(space_id));
