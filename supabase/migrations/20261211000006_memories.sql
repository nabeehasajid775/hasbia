-- Hasbia 6: Memories helpers.
-- 1) sealed_teasers: lets members know a sealed letter or time capsule exists (who, when it opens)
--    without revealing what is inside. Letters addressed to other people are never teased.
-- 2) Collections are shared: any member may change a collection's item list.

create function public.sealed_teasers(sid uuid)
returns table (id uuid, kind text, author_id uuid, unlock_at timestamptz, parent_id uuid, created_at timestamptz, title text)
language sql stable security definer set search_path = '' as $$
  select i.id, i.kind, i.author_id,
         coalesce(i.unlock_at, p.unlock_at) as unlock_at,
         i.parent_id, i.created_at,
         case when i.kind = 'capsule' then left(i.data->>'title', 80) end as title
  from public.items i
  left join public.items p on p.id = i.parent_id
  where i.space_id = sid
    and public.is_space_member(sid)
    and i.author_id <> auth.uid()
    and i.kind in ('letter', 'capsule', 'capsule_entry')
    and (i.audience is null or auth.uid() = any (i.audience))
    and (
      (i.unlock_at is not null and i.unlock_at > now())
      or (p.unlock_at is not null and p.unlock_at > now())
    );
$$;
revoke all on function public.sealed_teasers(uuid) from public, anon;
grant execute on function public.sealed_teasers(uuid) to authenticated;

create or replace function public.guard_item_update() returns trigger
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
     or new.happened_on is distinct from old.happened_on
     or (new.data <> old.data and old.kind not in ('bucket', 'collection')) then
    raise exception 'only the author can change this';
  end if;
  return new;
end;
$$;
