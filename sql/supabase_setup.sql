-- =====================================================================
-- PPISBOOK — Supabase setup. Run once in: Dashboard > SQL Editor > New query.
-- Safe to re-run (uses IF NOT EXISTS / DROP POLICY IF EXISTS).
-- =====================================================================

-- ---------- Helper: updated_at trigger ----------
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------- Tables ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  full_name text not null,
  email text,
  avatar_url text,
  cover_url text,
  bio text default '',
  location text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists posts_created_idx on public.posts (created_at desc);
create index if not exists posts_user_idx on public.posts (user_id);

create table if not exists public.post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  url text not null,
  media_type text not null check (media_type in ('image','video')),
  created_at timestamptz not null default now()
);
create index if not exists post_media_post_idx on public.post_media (post_id);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (length(trim(content)) > 0),
  created_at timestamptz not null default now()
);
create index if not exists comments_post_idx on public.comments (post_id, created_at);

create table if not exists public.reactions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null default 'like' check (type in ('like','love','care','haha','wow','sad','angry')),
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id),
  unique (requester_id, addressee_id)
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists cp_user_idx on public.conversation_participants (user_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text default '',
  media_path text,
  media_type text check (media_type in ('image','video')),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (coalesce(length(content),0) > 0 or media_path is not null)
);
create index if not exists messages_conv_idx on public.messages (conversation_id, created_at);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('friend_request','friend_accept','reaction','comment','message')),
  post_id uuid references public.posts(id) on delete cascade,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notif_user_idx on public.notifications (user_id, created_at desc);

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  media_url text not null,
  caption text default '',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);
create index if not exists stories_exp_idx on public.stories (expires_at desc);

-- updated_at triggers
drop trigger if exists t_profiles_upd on public.profiles;
create trigger t_profiles_upd before update on public.profiles for each row execute function public.set_updated_at();
drop trigger if exists t_posts_upd on public.posts;
create trigger t_posts_upd before update on public.posts for each row execute function public.set_updated_at();
drop trigger if exists t_friend_upd on public.friendships;
create trigger t_friend_upd before update on public.friendships for each row execute function public.set_updated_at();

-- ---------- Auto-create profile on signup ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare uname text;
begin
  uname := lower(coalesce(new.raw_user_meta_data->>'username', split_part(new.email,'@',1)));
  uname := regexp_replace(uname, '[^a-z0-9_.]', '', 'g');
  if length(uname) < 3 then uname := 'user' || substr(replace(new.id::text,'-',''),1,6); end if;
  uname := substr(uname,1,20);
  if exists (select 1 from public.profiles where username = uname) then
    uname := substr(uname,1,13) || substr(replace(new.id::text,'-',''),1,6);
  end if;
  insert into public.profiles (id, username, full_name, email)
  values (new.id, uname, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), new.email)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- Helper: conversation membership (avoids RLS recursion) ----------
create or replace function public.is_participant(cid uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.conversation_participants where conversation_id = cid and user_id = auth.uid());
$$;

-- ---------- RPC: find or create a 1-to-1 conversation ----------
create or replace function public.get_or_create_conversation(other_user uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid; me uuid := auth.uid();
begin
  if me is null then raise exception 'Not authenticated'; end if;
  if other_user = me then raise exception 'Cannot message yourself'; end if;
  select a.conversation_id into cid
    from conversation_participants a join conversation_participants b on a.conversation_id = b.conversation_id
    where a.user_id = me and b.user_id = other_user
      and (select count(*) from conversation_participants c where c.conversation_id = a.conversation_id) = 2
    limit 1;
  if cid is null then
    insert into conversations default values returning id into cid;
    insert into conversation_participants (conversation_id, user_id) values (cid, me), (cid, other_user);
  end if;
  return cid;
end $$;
grant execute on function public.get_or_create_conversation(uuid) to authenticated;

-- bump conversation.updated_at when a message arrives
create or replace function public.touch_conversation() returns trigger language plpgsql security definer set search_path = public as $$
begin update conversations set updated_at = now() where id = new.conversation_id; return new; end $$;
drop trigger if exists t_msg_touch on public.messages;
create trigger t_msg_touch after insert on public.messages for each row execute function public.touch_conversation();

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.post_media enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;
alter table public.friendships enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.stories enable row level security;

-- profiles: public read (needed for username check at signup), edit own only
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select using (true);
drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- posts
drop policy if exists "posts read" on public.posts;
create policy "posts read" on public.posts for select to authenticated using (true);
drop policy if exists "posts insert own" on public.posts;
create policy "posts insert own" on public.posts for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "posts update own" on public.posts;
create policy "posts update own" on public.posts for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "posts delete own" on public.posts;
create policy "posts delete own" on public.posts for delete to authenticated using (user_id = auth.uid());

-- post_media
drop policy if exists "pm read" on public.post_media;
create policy "pm read" on public.post_media for select to authenticated using (true);
drop policy if exists "pm insert own" on public.post_media;
create policy "pm insert own" on public.post_media for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid()));
drop policy if exists "pm delete own" on public.post_media;
create policy "pm delete own" on public.post_media for delete to authenticated using (user_id = auth.uid());

-- comments (author or post owner can delete)
drop policy if exists "comments read" on public.comments;
create policy "comments read" on public.comments for select to authenticated using (true);
drop policy if exists "comments insert own" on public.comments;
create policy "comments insert own" on public.comments for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "comments delete own" on public.comments;
create policy "comments delete own" on public.comments for delete to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid()));

-- reactions
drop policy if exists "reactions read" on public.reactions;
create policy "reactions read" on public.reactions for select to authenticated using (true);
drop policy if exists "reactions insert own" on public.reactions;
create policy "reactions insert own" on public.reactions for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "reactions update own" on public.reactions;
create policy "reactions update own" on public.reactions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "reactions delete own" on public.reactions;
create policy "reactions delete own" on public.reactions for delete to authenticated using (user_id = auth.uid());

-- friendships: only the two people involved
drop policy if exists "friend read" on public.friendships;
create policy "friend read" on public.friendships for select to authenticated using (auth.uid() in (requester_id, addressee_id));
drop policy if exists "friend insert" on public.friendships;
create policy "friend insert" on public.friendships for insert to authenticated with check (requester_id = auth.uid() and status = 'pending');
drop policy if exists "friend respond" on public.friendships;
create policy "friend respond" on public.friendships for update to authenticated using (addressee_id = auth.uid()) with check (addressee_id = auth.uid());
drop policy if exists "friend delete" on public.friendships;
create policy "friend delete" on public.friendships for delete to authenticated using (auth.uid() in (requester_id, addressee_id));

-- conversations (created only through get_or_create_conversation)
drop policy if exists "conv read" on public.conversations;
create policy "conv read" on public.conversations for select to authenticated using (public.is_participant(id));

drop policy if exists "cp read" on public.conversation_participants;
create policy "cp read" on public.conversation_participants for select to authenticated using (public.is_participant(conversation_id));
drop policy if exists "cp update own" on public.conversation_participants;
create policy "cp update own" on public.conversation_participants for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- messages: only participants; sender must be yourself
drop policy if exists "msg read" on public.messages;
create policy "msg read" on public.messages for select to authenticated using (public.is_participant(conversation_id));
drop policy if exists "msg insert" on public.messages;
create policy "msg insert" on public.messages for insert to authenticated with check (sender_id = auth.uid() and public.is_participant(conversation_id));
drop policy if exists "msg mark read" on public.messages;
create policy "msg mark read" on public.messages for update to authenticated using (public.is_participant(conversation_id) and sender_id <> auth.uid());

-- notifications
drop policy if exists "notif read own" on public.notifications;
create policy "notif read own" on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists "notif insert as actor" on public.notifications;
create policy "notif insert as actor" on public.notifications for insert to authenticated with check (actor_id = auth.uid() and user_id <> auth.uid());
drop policy if exists "notif update own" on public.notifications;
create policy "notif update own" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "notif delete own" on public.notifications;
create policy "notif delete own" on public.notifications for delete to authenticated using (user_id = auth.uid());

-- stories
drop policy if exists "stories read" on public.stories;
create policy "stories read" on public.stories for select to authenticated using (expires_at > now() or user_id = auth.uid());
drop policy if exists "stories insert own" on public.stories;
create policy "stories insert own" on public.stories for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "stories delete own" on public.stories;
create policy "stories delete own" on public.stories for delete to authenticated using (user_id = auth.uid());

-- ---------- Storage buckets ----------
-- profile-pictures, post-media, story-media: public read (shown to all users).
-- message-attachments: PRIVATE; only conversation participants can read (signed URLs).
insert into storage.buckets (id, name, public) values
  ('profile-pictures','profile-pictures', true),
  ('post-media','post-media', true),
  ('story-media','story-media', true),
  ('message-attachments','message-attachments', false)
on conflict (id) do update set public = excluded.public;

-- Upload convention: first folder = your user id  (e.g. <uid>/avatar.png).
-- message-attachments convention: <conversation_id>/<uid>/<file>.
do $$
declare b text;
begin
  foreach b in array array['profile-pictures','post-media','story-media'] loop
    execute format('drop policy if exists "%s upload own" on storage.objects', b);
    execute format('create policy "%s upload own" on storage.objects for insert to authenticated with check (bucket_id = %L and (storage.foldername(name))[1] = auth.uid()::text)', b, b);
    execute format('drop policy if exists "%s update own" on storage.objects', b);
    execute format('create policy "%s update own" on storage.objects for update to authenticated using (bucket_id = %L and (storage.foldername(name))[1] = auth.uid()::text)', b, b);
    execute format('drop policy if exists "%s delete own" on storage.objects', b);
    execute format('create policy "%s delete own" on storage.objects for delete to authenticated using (bucket_id = %L and (storage.foldername(name))[1] = auth.uid()::text)', b, b);
    execute format('drop policy if exists "%s public read" on storage.objects', b);
    execute format('create policy "%s public read" on storage.objects for select using (bucket_id = %L)', b, b);
  end loop;
end $$;

drop policy if exists "msgatt upload" on storage.objects;
create policy "msgatt upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'message-attachments' and (storage.foldername(name))[2] = auth.uid()::text
              and public.is_participant(((storage.foldername(name))[1])::uuid));
drop policy if exists "msgatt read" on storage.objects;
create policy "msgatt read" on storage.objects for select to authenticated
  using (bucket_id = 'message-attachments' and public.is_participant(((storage.foldername(name))[1])::uuid));
drop policy if exists "msgatt delete own" on storage.objects;
create policy "msgatt delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'message-attachments' and (storage.foldername(name))[2] = auth.uid()::text);

-- ---------- Realtime ----------
do $$
declare t text;
begin
  foreach t in array array['messages','notifications','posts','comments','reactions','friendships'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;


-- ############ STAGE 6 (messenger upgrade + profile options) ############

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