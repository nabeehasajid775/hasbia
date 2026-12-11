-- Hasbia 5/5: file storage and realtime.

-- Private bucket. Paths: spaces/<space_id>/<uuid>.<ext>  and  avatars/<user_id>/<uuid>.<ext>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('space-media', 'space-media', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

create function public.storage_space_id(object_name text) returns uuid
language plpgsql immutable as $$
begin
  if split_part(object_name, '/', 1) = 'spaces' then return public.try_uuid(split_part(object_name, '/', 2)); end if;
  return null;
end;
$$;

create policy "space media: members read" on storage.objects for select to authenticated using (
  bucket_id = 'space-media' and (
    public.is_space_member(public.storage_space_id(name))
    or (split_part(name, '/', 1) = 'avatars'
        and (split_part(name, '/', 2) = auth.uid()::text
             or public.shares_space_with(public.try_uuid(split_part(name, '/', 2)))))
  )
);
create policy "space media: members upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'space-media' and (
    public.is_space_member(public.storage_space_id(name))
    or (split_part(name, '/', 1) = 'avatars' and split_part(name, '/', 2) = auth.uid()::text)
  )
);
create policy "space media: uploader deletes" on storage.objects for delete to authenticated using (
  bucket_id = 'space-media' and owner_id = auth.uid()::text
);

-- Realtime database changes for live updates.
alter publication supabase_realtime add table
  public.items, public.comments, public.reactions, public.events,
  public.game_sessions, public.game_players, public.game_turns, public.space_members;

-- Private broadcast/presence channels. Topic format: space:<space_id>[:anything]
-- Used for presence, WebRTC signaling, live drawing strokes and countdown ticks.
create policy "realtime: members listen" on realtime.messages for select to authenticated using (
  split_part(realtime.topic(), ':', 1) = 'space'
  and public.is_space_member(public.try_uuid(split_part(realtime.topic(), ':', 2)))
);
create policy "realtime: members send" on realtime.messages for insert to authenticated with check (
  split_part(realtime.topic(), ':', 1) = 'space'
  and public.is_space_member(public.try_uuid(split_part(realtime.topic(), ':', 2)))
);
