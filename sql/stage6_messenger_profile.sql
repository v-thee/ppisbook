-- =====================================================================
-- PPISBOOK Stage 6 — Messenger upgrade + profile display options.
-- Run once in Supabase > SQL Editor (safe to re-run).
-- Adds: group chats, reply / edit / unsend / delete-for-me / message reactions,
--       relationship status, followers, public-figure toggle.
-- =====================================================================

-- ---------- Group chats ----------
alter table public.conversations add column if not exists is_group boolean not null default false;
alter table public.conversations add column if not exists name text;
alter table public.conversations add column if not exists created_by uuid references public.profiles(id) on delete set null;

-- ---------- Message extras ----------
alter table public.messages add column if not exists reply_to uuid references public.messages(id) on delete set null;
alter table public.messages add column if not exists edited_at timestamptz;
alter table public.messages add column if not exists deleted_at timestamptz;

do $$
declare c text;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.messages'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) ilike '%media_path IS NOT NULL%' loop
    execute format('alter table public.messages drop constraint %I', c);
  end loop;
  alter table public.messages drop constraint if exists messages_has_body;
  alter table public.messages add constraint messages_has_body
    check (deleted_at is not null or coalesce(length(content),0) > 0 or media_path is not null);
end $$;

-- Reactions on messages
create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null default 'like' check (type in ('like','love','care','haha','wow','sad','angry')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
-- "Delete for you" (hides a message only for the person who removed it)
create table if not exists public.message_hidden (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

alter table public.message_reactions enable row level security;
alter table public.message_hidden enable row level security;

drop policy if exists "mr read" on public.message_reactions;
create policy "mr read" on public.message_reactions for select to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id and public.is_participant(m.conversation_id)));
drop policy if exists "mr insert" on public.message_reactions;
create policy "mr insert" on public.message_reactions for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.messages m where m.id = message_id and public.is_participant(m.conversation_id)));
drop policy if exists "mr update" on public.message_reactions;
create policy "mr update" on public.message_reactions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "mr delete" on public.message_reactions;
create policy "mr delete" on public.message_reactions for delete to authenticated using (user_id = auth.uid());

drop policy if exists "mh read" on public.message_hidden;
create policy "mh read" on public.message_hidden for select to authenticated using (user_id = auth.uid());
drop policy if exists "mh insert" on public.message_hidden;
create policy "mh insert" on public.message_hidden for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.messages m where m.id = message_id and public.is_participant(m.conversation_id)));
drop policy if exists "mh delete" on public.message_hidden;
create policy "mh delete" on public.message_hidden for delete to authenticated using (user_id = auth.uid());

-- Only the sender may edit / unsend a message. "Seen" is set through mark_conversation_read() below,
-- so other participants can no longer update message rows directly.
drop policy if exists "msg mark read" on public.messages;
drop policy if exists "msg update own" on public.messages;
create policy "msg update own" on public.messages for update to authenticated
  using (sender_id = auth.uid())
  with check (sender_id = auth.uid() and public.is_participant(conversation_id));

-- Members can leave a group
drop policy if exists "cp delete own" on public.conversation_participants;
create policy "cp delete own" on public.conversation_participants for delete to authenticated using (user_id = auth.uid());

-- ---------- Functions ----------
create or replace function public.mark_conversation_read(cid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_participant(cid) then raise exception 'Not a participant'; end if;
  update public.messages set read_at = now() where conversation_id = cid and sender_id <> auth.uid() and read_at is null;
  update public.conversation_participants set last_read_at = now() where conversation_id = cid and user_id = auth.uid();
end $$;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

create or replace function public.unread_message_count() returns integer
language sql security definer stable set search_path = public as $$
  select count(*)::int from public.messages m
  join public.conversation_participants p on p.conversation_id = m.conversation_id and p.user_id = auth.uid()
  where m.sender_id <> auth.uid() and m.deleted_at is null and m.created_at > p.last_read_at;
$$;
grant execute on function public.unread_message_count() to authenticated;

-- 1-to-1 chats only (ignores group chats)
create or replace function public.get_or_create_conversation(other_user uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid; me uuid := auth.uid();
begin
  if me is null then raise exception 'Not authenticated'; end if;
  if other_user = me then raise exception 'Cannot message yourself'; end if;
  select a.conversation_id into cid
    from conversation_participants a
    join conversation_participants b on a.conversation_id = b.conversation_id
    join conversations c on c.id = a.conversation_id
    where a.user_id = me and b.user_id = other_user and c.is_group = false
      and (select count(*) from conversation_participants x where x.conversation_id = a.conversation_id) = 2
    limit 1;
  if cid is null then
    insert into conversations default values returning id into cid;
    insert into conversation_participants (conversation_id, user_id) values (cid, me), (cid, other_user);
  end if;
  return cid;
end $$;
grant execute on function public.get_or_create_conversation(uuid) to authenticated;

create or replace function public.create_group_conversation(group_name text, member_ids uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid; me uuid := auth.uid(); cnt int;
begin
  if me is null then raise exception 'Not authenticated'; end if;
  group_name := trim(coalesce(group_name, ''));
  if length(group_name) < 1 then raise exception 'Please enter a group name'; end if;
  select count(distinct x) into cnt from unnest(member_ids) x where x <> me and exists (select 1 from public.profiles p where p.id = x);
  if cnt < 2 then raise exception 'Pick at least 2 people for a group'; end if;
  insert into conversations (is_group, name, created_by) values (true, left(group_name, 60), me) returning id into cid;
  insert into conversation_participants (conversation_id, user_id) values (cid, me);
  insert into conversation_participants (conversation_id, user_id)
    select distinct cid, x from unnest(member_ids) x where x <> me and exists (select 1 from public.profiles p where p.id = x)
    on conflict do nothing;
  return cid;
end $$;
grant execute on function public.create_group_conversation(text, uuid[]) to authenticated;

create or replace function public.add_group_members(cid uuid, member_ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_participant(cid) then raise exception 'Not a participant'; end if;
  if not exists (select 1 from conversations where id = cid and is_group) then raise exception 'Not a group chat'; end if;
  insert into conversation_participants (conversation_id, user_id)
    select distinct cid, x from unnest(member_ids) x where exists (select 1 from public.profiles p where p.id = x)
    on conflict do nothing;
end $$;
grant execute on function public.add_group_members(uuid, uuid[]) to authenticated;

create or replace function public.rename_group(cid uuid, new_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_participant(cid) then raise exception 'Not a participant'; end if;
  new_name := trim(coalesce(new_name, ''));
  if length(new_name) < 1 then raise exception 'Please enter a group name'; end if;
  update conversations set name = left(new_name, 60), updated_at = now() where id = cid and is_group;
end $$;
grant execute on function public.rename_group(uuid, text) to authenticated;

-- ---------- Profile display options ----------
alter table public.profiles add column if not exists relationship_status text not null default '' check (length(relationship_status) <= 40);
alter table public.profiles add column if not exists show_relationship boolean not null default true;
alter table public.profiles add column if not exists show_followers boolean not null default true;
alter table public.profiles add column if not exists custom_followers_count bigint check (custom_followers_count is null or custom_followers_count >= 0);
alter table public.profiles add column if not exists is_public_figure boolean not null default false;

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index if not exists follows_following_idx on public.follows (following_id);
alter table public.follows enable row level security;
drop policy if exists "follows read" on public.follows;
create policy "follows read" on public.follows for select to authenticated using (true);
drop policy if exists "follows insert" on public.follows;
create policy "follows insert" on public.follows for insert to authenticated with check (follower_id = auth.uid());
drop policy if exists "follows delete" on public.follows;
create policy "follows delete" on public.follows for delete to authenticated using (follower_id = auth.uid());

-- notifications: allow the new "follow" type
do $$
declare c text;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.notifications'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) ilike '%friend_request%' loop
    execute format('alter table public.notifications drop constraint %I', c);
  end loop;
  alter table public.notifications drop constraint if exists notifications_type_check;
  alter table public.notifications add constraint notifications_type_check
    check (type in ('friend_request','friend_accept','reaction','comment','message','follow'));
end $$;

-- ---------- Realtime ----------
do $$
declare t text;
begin
  foreach t in array array['message_reactions','conversations','conversation_participants','follows'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;