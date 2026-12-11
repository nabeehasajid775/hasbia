-- Hasbia security test. Run as a superuser against a database with the migrations applied:
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/policies.sql
-- It creates throwaway users, checks what each one can see and do, and rolls everything back.
-- Users: A and B share a duo; A, B and C share a group; D is an outsider.

begin;

create schema tst;
grant usage on schema tst to authenticated;
create function tst.ok(cond boolean, label text) returns text language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FAIL: %', label; end if;
  return 'ok  ' || label;
end $$;
create function tst.fails(stmt text, label text) returns text language plpgsql as $$
begin
  execute stmt;
  raise exception 'FAIL (no error): %', label;
exception when others then
  if sqlerrm like 'FAIL (no error)%' then raise; end if;
  return 'ok  ' || label || '  [' || sqlerrm || ']';
end $$;
create function tst.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false);
  perform set_config('request.jwt.claim.sub', uid::text, false);
end $$;
create table tst.ids (k text primary key, v uuid);
grant select, insert on tst.ids to authenticated;
grant execute on all functions in schema tst to authenticated;
create function tst.id(key text) returns uuid language sql stable as $$ select v from tst.ids where k = key $$;
grant execute on function tst.id(text) to authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'ayla@test.local', '{"display_name":"Ayla"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'bo@test.local', '{"display_name":"Bo"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'cy@test.local', '{}'),
  ('dddddddd-0000-0000-0000-000000000004', 'dee@test.local', '{}');
insert into tst.ids values ('A','aaaaaaaa-0000-0000-0000-000000000001'), ('B','bbbbbbbb-0000-0000-0000-000000000002'),
  ('C','cccccccc-0000-0000-0000-000000000003'), ('D','dddddddd-0000-0000-0000-000000000004');

select tst.ok((select display_name from public.profiles where id = tst.id('A')) = 'Ayla', 'profile created from sign-up name');
select tst.ok((select display_name from public.profiles where id = tst.id('C')) = 'cy', 'profile name falls back to email');

set role authenticated;

-- ---------- Spaces and invites ----------
select tst.as_user(tst.id('A'));
with s as (insert into public.spaces (name, vibe, size, created_by) values ('Us two', 'couple', 'duo', tst.id('A')) returning id)
insert into tst.ids select 'duo', id from s;
with s as (insert into public.spaces (name, vibe, size, created_by) values ('The crew', 'crew', 'group', tst.id('A')) returning id)
insert into tst.ids select 'group', id from s;
select tst.ok((select role from public.space_members where space_id = tst.id('duo') and user_id = tst.id('A')) = 'owner', 'creator is owner');
insert into public.space_invites (space_id, created_by) values (tst.id('duo'), tst.id('A'));
insert into public.space_invites (space_id, created_by) values (tst.id('group'), tst.id('A'));
-- Codes are shared out of band (a link); copy them where the other users can read them.
reset role;
create table tst.codes as select space_id, code from public.space_invites;
grant select on tst.codes to authenticated;
set role authenticated;

select tst.as_user(tst.id('D'));
select tst.ok((select count(*) from public.spaces) = 0, 'outsider sees no spaces');
select tst.ok((select name from public.invite_preview((select code from tst.codes where space_id = tst.id('duo')))) = 'Us two', 'invite preview shows space name to non-member');
select tst.fails($$insert into public.space_invites (space_id, created_by) values (tst.id('duo'), tst.id('D'))$$, 'outsider cannot create invites');

select tst.as_user(tst.id('B'));
select tst.ok(public.join_space((select code from tst.codes where space_id = tst.id('duo'))) = tst.id('duo'), 'B joins duo by link');
select tst.ok(public.join_space((select code from tst.codes where space_id = tst.id('group'))) = tst.id('group'), 'B joins group by link');
select tst.ok((select count(*) from public.spaces) = 2, 'B sees both spaces');
select tst.ok((select display_name from public.profiles where id = tst.id('A')) = 'Ayla', 'B sees space-mate profile');
select tst.fails($$update public.space_members set role = 'owner' where user_id = tst.id('B') and space_id = tst.id('duo')$$, 'B cannot promote self');
select tst.fails($$select public.join_space('nope-not-a-code')$$, 'bad invite code rejected');

select tst.as_user(tst.id('C'));
select tst.fails($$select public.join_space((select code from tst.codes where space_id = tst.id('duo')))$$, 'third person cannot join a full duo');
select tst.ok(public.join_space((select code from tst.codes where space_id = tst.id('group'))) = tst.id('group'), 'C joins group');
select tst.ok((select count(*) from public.spaces) = 1, 'C sees only the group');

select tst.as_user(tst.id('D'));
select tst.ok((select count(*) from public.profiles) = 1, 'outsider sees only own profile');

-- ---------- Items: notes, sealed letters, audiences, capsules ----------
select tst.as_user(tst.id('A'));
with x as (insert into public.items (space_id, author_id, kind, data) values (tst.id('duo'), tst.id('A'), 'note', '{"text":"hi"}') returning id)
insert into tst.ids select 'note', id from x;
with x as (insert into public.items (space_id, author_id, kind, data, unlock_at) values (tst.id('duo'), tst.id('A'), 'letter', '{"body":"open tomorrow"}', now() + interval '1 day') returning id)
insert into tst.ids select 'sealed', id from x;
with x as (insert into public.items (space_id, author_id, kind, data, audience) values (tst.id('group'), tst.id('A'), 'letter', '{"body":"just for Bo"}', array[tst.id('B')]) returning id)
insert into tst.ids select 'forB', id from x;
with x as (insert into public.items (space_id, author_id, kind, data, unlock_at) values (tst.id('group'), tst.id('A'), 'capsule', '{"title":"2027"}', now() + interval '30 days') returning id)
insert into tst.ids select 'capsule', id from x;
with x as (insert into public.items (space_id, author_id, kind, data) values (tst.id('group'), tst.id('A'), 'bucket', '{"title":"Road trip","done":false}') returning id)
insert into tst.ids select 'bucket', id from x;
select tst.ok(public.can_see_item(tst.id('sealed')), 'author sees own sealed letter');

select tst.as_user(tst.id('B'));
select tst.ok(public.can_see_item(tst.id('note')), 'B sees note');
select tst.ok(not exists (select 1 from public.items where id = tst.id('sealed')), 'B cannot see sealed letter yet');
select tst.ok(exists (select 1 from public.items where id = tst.id('forB')), 'B sees letter addressed to B');
select tst.fails($$insert into public.comments (item_id, space_id, author_id, body) values (tst.id('sealed'), tst.id('duo'), tst.id('B'), 'peek')$$, 'B cannot comment on a sealed letter');
insert into public.comments (item_id, space_id, author_id, body) values (tst.id('note'), tst.id('duo'), tst.id('B'), 'cute');
insert into public.reactions (item_id, space_id, user_id, emoji) values (tst.id('note'), tst.id('duo'), tst.id('B'), '💖');
update public.items set wall = '{"x":0.3,"y":0.4,"rotation":-4}' where id = tst.id('note');
select tst.ok((select wall->>'x' from public.items where id = tst.id('note')) = '0.3', 'B can move A''s note on the wall');
select tst.fails($$update public.items set data = '{"text":"hacked"}' where id = tst.id('note')$$, 'B cannot rewrite A''s note');
update public.items set data = '{"title":"Road trip","done":true}' where id = tst.id('bucket');
select tst.ok((select (data->>'done')::boolean from public.items where id = tst.id('bucket')), 'B can tick a shared bucket-list item');
with x as (insert into public.items (space_id, author_id, kind, data, parent_id) values (tst.id('group'), tst.id('B'), 'capsule_entry', '{"text":"future us"}', tst.id('capsule')) returning id)
insert into tst.ids select 'entry', id from x;
select tst.ok(exists (select 1 from public.items where id = tst.id('entry')), 'B sees own capsule entry');

-- Memories: teasers say a sealed thing exists without showing it; collections are shared.
select tst.ok((select count(*) from public.sealed_teasers(tst.id('duo')) where id = tst.id('sealed')) = 1, 'B is teased about A''s sealed letter');
select tst.ok(not exists (select 1 from public.sealed_teasers(tst.id('duo')) t where t.title is not null), 'teaser carries no letter content');
select tst.ok((select count(*) from public.sealed_teasers(tst.id('group')) where id = tst.id('capsule') and title = '2027') = 1, 'B sees the sealed capsule''s title and date');
select tst.fails($$update public.items set happened_on = '2001-01-01' where id = tst.id('note')$$, 'B cannot redate A''s memory');
select tst.as_user(tst.id('C'));
select tst.ok(not exists (select 1 from public.items where id = tst.id('forB')), 'C cannot see letter addressed only to B');
select tst.ok(not exists (select 1 from public.items where id = tst.id('entry')), 'C cannot see capsule entry before capsule opens');
select tst.ok(not exists (select 1 from public.items where space_id = tst.id('duo')), 'C sees nothing in the duo');
select tst.ok((select count(*) from public.comments where item_id = tst.id('note')) = 0, 'C cannot read duo comments');

select tst.ok(not exists (select 1 from public.sealed_teasers(tst.id('duo'))), 'C gets no teasers for a Space they are not in');
select tst.ok(not exists (select 1 from public.sealed_teasers(tst.id('group')) where id = tst.id('forB')), 'C is not teased about a letter for B');
select tst.ok((select count(*) from public.sealed_teasers(tst.id('group')) where id = tst.id('entry')) = 1, 'C is teased that B added to the capsule');
with x as (insert into public.items (space_id, author_id, kind, data) values (tst.id('group'), tst.id('C'), 'collection', '{"title":"Trips","item_ids":[]}') returning id)
insert into tst.ids select 'coll', id from x;
select tst.as_user(tst.id('A'));
select tst.ok(not exists (select 1 from public.items where id = tst.id('entry')), 'A (capsule author) cannot see B''s entry before it opens');
update public.items set data = '{"title":"Trips","item_ids":["x"]}' where id = tst.id('coll');
select tst.ok((select data->'item_ids'->>0 from public.items where id = tst.id('coll')) = 'x', 'A can add to C''s shared collection');
select tst.ok((select count(*) from public.comments where item_id = tst.id('note')) = 1, 'A reads B''s comment');
select tst.ok((select count(*) from public.reactions where item_id = tst.id('note')) = 1, 'A sees B''s reaction');

-- Open the capsule and the sealed letter by moving time: rewrite unlock_at as superuser.
reset role;
update public.items set unlock_at = now() - interval '1 minute' where id in (tst.id('capsule'), tst.id('sealed'));
set role authenticated;
select tst.as_user(tst.id('C'));
select tst.ok(exists (select 1 from public.items where id = tst.id('entry')), 'C sees capsule entry once the capsule opens');
select tst.fails($$insert into public.items (space_id, author_id, kind, data, parent_id) values (tst.id('group'), tst.id('C'), 'capsule_entry', '{}', tst.id('capsule'))$$, 'no new entries in an opened capsule');
select tst.as_user(tst.id('B'));
select tst.ok(exists (select 1 from public.items where id = tst.id('sealed')), 'B sees the letter after its unlock time');
select tst.ok(not exists (select 1 from public.sealed_teasers(tst.id('duo'))), 'no teaser once the letter is open');

-- ---------- Plans ----------
select tst.as_user(tst.id('B'));
with x as (insert into public.events (space_id, created_by, title, kind, starts_at) values (tst.id('duo'), tst.id('B'), 'Movie night', 'date_night', now() + interval '3 days') returning id)
insert into tst.ids select 'event', id from x;
select tst.as_user(tst.id('A'));
update public.events set done_at = now() where id = tst.id('event');
select tst.ok((select done_at is not null from public.events where id = tst.id('event')), 'A can mark B''s plan done');
select tst.as_user(tst.id('C'));
select tst.ok(not exists (select 1 from public.events where id = tst.id('event')), 'C cannot see duo plans');

-- ---------- Playground ----------
select tst.as_user(tst.id('B'));
with x as (insert into public.game_sessions (space_id, game_key, created_by) values (tst.id('group'), 'draw_guess', tst.id('B')) returning id)
insert into tst.ids select 'game', id from x;
select tst.ok(public.game_join(tst.id('game')) = 0, 'B takes seat 0');
insert into public.game_turns (session_id, user_id, round, kind, payload, private) values (tst.id('game'), tst.id('B'), 0, 'secret', '{"answer":"Pizza"}', true);
select tst.as_user(tst.id('C'));
select tst.ok(public.game_join(tst.id('game')) = 1, 'C takes seat 1');
select tst.ok(not exists (select 1 from public.game_turns where session_id = tst.id('game') and kind = 'secret'), 'C cannot read the secret word');
select tst.ok(public.game_check_guess(tst.id('game'), 0, ' pizza! '), 'correct guess accepted without revealing');
select tst.ok(not public.game_check_guess(tst.id('game'), 0, 'pasta'), 'wrong guess rejected');
select tst.ok(public.game_apply(tst.id('game'), 0, '{"phase":"reveal"}', 'active', 0) = 1, 'move saved with version check');
select tst.fails($$select public.game_apply(tst.id('game'), 0, '{"phase":"stale"}')$$, 'stale move rejected (version conflict)');
select tst.ok(exists (select 1 from public.game_turns where session_id = tst.id('game') and kind = 'secret'), 'secret visible after reveal');
select tst.as_user(tst.id('D'));
select tst.ok(not exists (select 1 from public.game_sessions), 'outsider sees no games');
select tst.fails($$select public.game_join(tst.id('game'))$$, 'outsider cannot join a game');

-- ---------- Storage and realtime ----------
select tst.as_user(tst.id('B'));
insert into storage.objects (bucket_id, name, owner_id) values ('space-media', 'spaces/' || tst.id('duo') || '/a.jpg', tst.id('B')::text);
insert into storage.objects (bucket_id, name, owner_id) values ('space-media', 'avatars/' || tst.id('B') || '/me.jpg', tst.id('B')::text);
select tst.as_user(tst.id('C'));
select tst.fails($$insert into storage.objects (bucket_id, name, owner_id) values ('space-media', 'spaces/' || tst.id('duo') || '/x.jpg', tst.id('C')::text)$$, 'C cannot upload into the duo');
select tst.ok(not exists (select 1 from storage.objects where name like 'spaces/' || tst.id('duo') || '%'), 'C cannot list duo files');
select tst.ok(exists (select 1 from storage.objects where name like 'avatars/' || tst.id('B') || '%'), 'C sees space-mate B''s avatar');
select tst.fails($$insert into storage.objects (bucket_id, name, owner_id) values ('space-media', 'avatars/' || tst.id('B') || '/evil.jpg', tst.id('C')::text)$$, 'C cannot upload as B''s avatar');
select tst.as_user(tst.id('D'));
select tst.ok(not exists (select 1 from storage.objects where name like 'avatars/' || tst.id('B') || '%'), 'outsider cannot see B''s avatar');

-- Private realtime channels (topic space:<id>:...). realtime.topic() reads the realtime.topic setting.
select tst.as_user(tst.id('B'));
select set_config('realtime.topic', 'space:' || tst.id('duo') || ':booth', false);
insert into realtime.messages (topic, extension, payload) values ('space:' || tst.id('duo') || ':booth', 'broadcast', '{"hi":1}');
select tst.ok(exists (select 1 from realtime.messages), 'member can send and receive on the space channel');
select tst.as_user(tst.id('C'));
select tst.fails($$insert into realtime.messages (topic, extension, payload) values ('space:' || tst.id('duo') || ':booth', 'broadcast', '{}')$$, 'non-member cannot send on the duo channel');
select tst.ok(not exists (select 1 from realtime.messages), 'non-member receives nothing on the duo channel');
select set_config('realtime.topic', '', false);

-- ---------- Leaving ----------
select tst.as_user(tst.id('A'));
select public.leave_space(tst.id('group'));
select tst.as_user(tst.id('B'));
select tst.ok((select role from public.space_members where space_id = tst.id('group') and user_id = tst.id('B')) = 'owner', 'ownership passes to longest member when owner leaves');
select public.leave_space(tst.id('group'));
select tst.as_user(tst.id('C'));
select public.leave_space(tst.id('group'));
reset role;
select tst.ok(not exists (select 1 from public.spaces where id = tst.id('group')), 'last member leaving deletes the space');

-- A creator who leaves a Space that still has members must lose access to it.
set role authenticated;
select tst.as_user(tst.id('A'));
select public.leave_space(tst.id('duo'));
select tst.ok(not exists (select 1 from public.spaces where id = tst.id('duo')), 'creator who left can''t see the space');
select tst.ok(not exists (select 1 from public.items where space_id = tst.id('duo')), 'creator who left can''t see its items');
select tst.as_user(tst.id('B'));
select tst.ok(exists (select 1 from public.spaces where id = tst.id('duo')), 'remaining member still sees it');
reset role;

select 'ALL POLICY TESTS PASSED';
rollback;
