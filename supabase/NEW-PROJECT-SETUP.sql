-- ============================================================
-- X-APP-MVP : NEW SUPABASE PROJECT SETUP (SCHEMA ONLY, NO DATA)
-- Generated: 2026-09-12T05:51:51Z
-- Run ONCE in new project: Dashboard > SQL Editor > New query > Paste > Run
-- Order mirrors current project setup (old project: dslbbaytvwhdkslpbzjq)
-- Does NOT copy any rows/data, only tables+functions+policies+buckets
-- ============================================================


-- ============================================================
-- SOURCE: supabase/schema.sql
-- ============================================================
create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  username text not null unique,
  phone_number text not null unique,
  phone_hash text generated always as (encode(digest(phone_number, 'sha256'), 'hex')) stored,
  phone_last4 text generated always as (right(regexp_replace(phone_number, '\D', '', 'g'), 4)) stored,
  avatar_path text,
  bio text,
  last_seen_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_username text;
begin
  normalized_username := lower(
    regexp_replace(
      coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1)),
      '[^a-zA-Z0-9_]+',
      '',
      'g'
    )
  );

  insert into public.profiles (id, full_name, username, phone_number, bio)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    coalesce(nullif(normalized_username, ''), 'user_' || replace(left(new.id::text, 8), '-', '')),
    new.raw_user_meta_data ->> 'phone_number',
    nullif(new.raw_user_meta_data ->> 'bio', '')
  )
  on conflict (id) do update
  set
    full_name = excluded.full_name,
    username = excluded.username,
    phone_number = excluded.phone_number,
    bio = coalesce(excluded.bio, public.profiles.bio);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

create table if not exists public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (follower_id, following_id),
  constraint follows_self_check check (follower_id <> following_id)
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  content text,
  image_path text,
  image_bucket text default 'post-media',
  image_mime_type text,
  reply_to_post_id uuid references public.posts (id) on delete set null,
  like_count integer not null default 0 check (like_count >= 0),
  comment_count integer not null default 0 check (comment_count >= 0),
  share_count integer not null default 0 check (share_count >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint posts_content_or_image_check
    check (nullif(btrim(coalesce(content, '')), '') is not null or image_path is not null)
);

create index if not exists posts_created_at_idx
on public.posts (created_at desc);

create index if not exists posts_user_created_at_idx
on public.posts (user_id, created_at desc);

drop trigger if exists set_posts_updated_at on public.posts;
create trigger set_posts_updated_at
before update on public.posts
for each row
execute function public.set_updated_at();

create table if not exists public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (post_id, user_id)
);

create index if not exists post_likes_user_idx
on public.post_likes (user_id, created_at desc);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  parent_comment_id uuid references public.post_comments (id) on delete cascade,
  body text not null,
  like_count integer not null default 0 check (like_count >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint post_comments_body_check check (nullif(btrim(body), '') is not null)
);

create index if not exists post_comments_post_created_idx
on public.post_comments (post_id, created_at);

create index if not exists post_comments_parent_idx
on public.post_comments (parent_comment_id);

drop trigger if exists set_post_comments_updated_at on public.post_comments;
create trigger set_post_comments_updated_at
before update on public.post_comments
for each row
execute function public.set_updated_at();

create or replace function public.refresh_post_like_count()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  target_post_id uuid := coalesce(new.post_id, old.post_id);
begin
  update public.posts
  set like_count = (
    select count(*)::integer
    from public.post_likes
    where post_id = target_post_id
  )
  where id = target_post_id;

  return coalesce(new, old);
end;
$$;

drop trigger if exists on_post_like_changed on public.post_likes;
create trigger on_post_like_changed
after insert or delete on public.post_likes
for each row
execute function public.refresh_post_like_count();

create or replace function public.refresh_post_comment_count()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  target_post_id uuid := coalesce(new.post_id, old.post_id);
begin
  update public.posts
  set comment_count = (
    select count(*)::integer
    from public.post_comments
    where post_id = target_post_id
  )
  where id = target_post_id;

  return coalesce(new, old);
end;
$$;

drop trigger if exists on_post_comment_changed on public.post_comments;
create trigger on_post_comment_changed
after insert or delete on public.post_comments
for each row
execute function public.refresh_post_comment_count();

create table if not exists public.contact_sync_entries (
  owner_id uuid not null references public.profiles (id) on delete cascade,
  display_name text not null,
  phone_hash text not null,
  phone_last4 text not null,
  matched_user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (owner_id, phone_hash)
);

create index if not exists contact_sync_entries_owner_match_idx
on public.contact_sync_entries (owner_id, matched_user_id);

drop trigger if exists set_contact_sync_entries_updated_at on public.contact_sync_entries;
create trigger set_contact_sync_entries_updated_at
before update on public.contact_sync_entries
for each row
execute function public.set_updated_at();

create table if not exists public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  direct_thread_key text not null unique,
  thread_kind text not null check (thread_kind in ('follow', 'contact')),
  created_by uuid not null references public.profiles (id) on delete cascade,
  last_message_preview text,
  last_message_at timestamptz,
  last_message_sender_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_chat_threads_updated_at on public.chat_threads;
create trigger set_chat_threads_updated_at
before update on public.chat_threads
for each row
execute function public.set_updated_at();

create table if not exists public.chat_thread_members (
  thread_id uuid not null references public.chat_threads (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default timezone('utc', now()),
  last_read_at timestamptz not null default timezone('utc', now()),
  primary key (thread_id, user_id)
);

create index if not exists chat_thread_members_user_idx
on public.chat_thread_members (user_id, thread_id);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.chat_threads (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text,
  media_path text,
  media_bucket text default 'chat-media',
  media_mime_type text,
  created_at timestamptz not null default timezone('utc', now()),
  delivered_at timestamptz,
  client_uid text,
  reply_to_message_id uuid references public.chat_messages (id) on delete set null,
  deleted_at timestamptz,
  deleted_by uuid references public.profiles (id) on delete set null,
  constraint chat_messages_body_or_media_check
    check (
      deleted_at is not null
      or nullif(btrim(coalesce(body, '')), '') is not null
      or media_path is not null
    )
);

create index if not exists chat_messages_thread_created_idx
on public.chat_messages (thread_id, created_at);

create index if not exists chat_messages_thread_delivered_idx
on public.chat_messages (thread_id, delivered_at)
where delivered_at is null;

create table if not exists public.chat_message_hides (
  message_id uuid not null references public.chat_messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  hidden_at timestamptz not null default timezone('utc', now()),
  primary key (message_id, user_id)
);

create index if not exists chat_message_hides_user_idx
on public.chat_message_hides (user_id, message_id);

-- Base helpers (defined early so language-sql functions below can reference them).
create or replace function public.is_mutual_follow(user_a uuid, user_b uuid)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.follows
    where follower_id = user_a and following_id = user_b
  )
  and exists (
    select 1
    from public.follows
    where follower_id = user_b and following_id = user_a
  );
$$;

create or replace function public.is_thread_member(selected_thread_id uuid, selected_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_thread_members
    where thread_id = selected_thread_id and user_id = selected_user_id
  );
$$;

create or replace function public.thread_peer_user_id(selected_thread_id uuid, selected_user_id uuid default auth.uid())
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select user_id
  from public.chat_thread_members
  where thread_id = selected_thread_id
    and user_id <> selected_user_id
  limit 1;
$$;

create or replace function public.can_message_user(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and target_user_id is not null
    and auth.uid() <> target_user_id;
$$;

create or replace function public.acknowledge_incoming_messages(selected_thread_id uuid default null)
returns void
language sql
security definer
set search_path = public
as $$
  update public.chat_messages as m
  set delivered_at = timezone('utc', now())
  where m.sender_id <> auth.uid()
    and m.delivered_at is null
    and public.is_thread_member(m.thread_id, auth.uid())
    and (selected_thread_id is null or m.thread_id = selected_thread_id);
$$;

create or replace function public.refresh_thread_preview(selected_thread_id uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  last_msg record;
begin
  select m.*
  into last_msg
  from public.chat_messages as m
  where m.thread_id = selected_thread_id
    and m.deleted_at is null
  order by m.created_at desc
  limit 1;

  if found then
    update public.chat_threads
    set
      last_message_preview = coalesce(
        nullif(left(btrim(coalesce(last_msg.body, '')), 120), ''),
        'Attachment'
      ),
      last_message_at = last_msg.created_at,
      last_message_sender_id = last_msg.sender_id,
      updated_at = timezone('utc', now())
    where id = selected_thread_id;
  else
    update public.chat_threads
    set
      last_message_preview = null,
      last_message_at = null,
      last_message_sender_id = null,
      updated_at = timezone('utc', now())
    where id = selected_thread_id;
  end if;
end;
$$;

create or replace function public.get_thread_messages(selected_thread_id uuid)
returns table (
  id uuid,
  thread_id uuid,
  sender_id uuid,
  body text,
  media_path text,
  media_bucket text,
  media_mime_type text,
  created_at timestamptz,
  delivered_at timestamptz,
  reply_to_message_id uuid,
  deleted_at timestamptz,
  deleted_by uuid
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    m.id,
    m.thread_id,
    m.sender_id,
    m.body,
    m.media_path,
    m.media_bucket,
    m.media_mime_type,
    m.created_at,
    m.delivered_at,
    m.reply_to_message_id,
    m.deleted_at,
    m.deleted_by
  from public.chat_messages as m
  where m.thread_id = selected_thread_id
    and public.is_thread_member(m.thread_id, auth.uid())
    and not exists (
      select 1
      from public.chat_message_hides as h
      where h.message_id = m.id
        and h.user_id = auth.uid()
    )
  order by m.created_at asc;
$$;

create or replace function public.get_thread_messages_page(
  selected_thread_id uuid,
  page_limit integer default 30,
  before_created_at timestamptz default null
)
returns table (
  id uuid,
  thread_id uuid,
  sender_id uuid,
  body text,
  media_path text,
  media_bucket text,
  media_mime_type text,
  created_at timestamptz,
  delivered_at timestamptz,
  reply_to_message_id uuid,
  deleted_at timestamptz,
  deleted_by uuid
)
language sql
stable
security invoker
set search_path = public
as $$
  with filtered as (
    select
      m.id,
      m.thread_id,
      m.sender_id,
      m.body,
      m.media_path,
      m.media_bucket,
      m.media_mime_type,
      m.created_at,
      m.delivered_at,
      m.reply_to_message_id,
      m.deleted_at,
      m.deleted_by
    from public.chat_messages as m
    where m.thread_id = selected_thread_id
      and public.is_thread_member(m.thread_id, auth.uid())
      and not exists (
        select 1
        from public.chat_message_hides as h
        where h.message_id = m.id
          and h.user_id = auth.uid()
      )
      and (
        before_created_at is null
        or m.created_at < before_created_at
      )
    order by m.created_at desc
    limit greatest(page_limit, 1) + 1
  )
  select *
  from filtered
  order by created_at asc;
$$;

create or replace function public.hide_chat_message(selected_message_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  msg record;
begin
  select *
  into msg
  from public.chat_messages
  where id = selected_message_id;

  if not found then
    raise exception 'Message not found';
  end if;

  if not public.is_thread_member(msg.thread_id, auth.uid()) then
    raise exception 'Not allowed';
  end if;

  insert into public.chat_message_hides (message_id, user_id)
  values (selected_message_id, auth.uid())
  on conflict do nothing;
end;
$$;

create or replace function public.delete_chat_message_for_everyone(selected_message_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  msg record;
begin
  select *
  into msg
  from public.chat_messages
  where id = selected_message_id;

  if not found then
    raise exception 'Message not found';
  end if;

  if msg.sender_id <> auth.uid() then
    raise exception 'Only the sender can delete for everyone';
  end if;

  if not public.is_thread_member(msg.thread_id, auth.uid()) then
    raise exception 'Not allowed';
  end if;

  if msg.deleted_at is not null then
    return;
  end if;

  update public.chat_messages
  set
    deleted_at = timezone('utc', now()),
    deleted_by = auth.uid(),
    body = null,
    media_path = null,
    media_bucket = null,
    media_mime_type = null
  where id = selected_message_id;

  perform public.refresh_thread_preview(msg.thread_id);
end;
$$;

create or replace function public.refresh_thread_on_message_delete()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    perform public.refresh_thread_preview(new.thread_id);
  end if;

  return new;
end;
$$;

drop trigger if exists on_chat_message_deleted on public.chat_messages;
create trigger on_chat_message_deleted
after update of deleted_at on public.chat_messages
for each row
execute function public.refresh_thread_on_message_delete();

create or replace function public.refresh_thread_from_message()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  update public.chat_threads
  set
    last_message_preview = coalesce(nullif(left(btrim(coalesce(new.body, '')), 120), ''), 'Attachment'),
    last_message_at = new.created_at,
    last_message_sender_id = new.sender_id,
    updated_at = new.created_at
  where id = new.thread_id;

  update public.chat_thread_members
  set last_read_at = greatest(last_read_at, new.created_at)
  where thread_id = new.thread_id and user_id = new.sender_id;

  return new;
end;
$$;

drop trigger if exists on_chat_message_created on public.chat_messages;
create trigger on_chat_message_created
after insert on public.chat_messages
for each row
execute function public.refresh_thread_from_message();

create or replace function public.is_mutual_follow(user_a uuid, user_b uuid)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.follows
    where follower_id = user_a and following_id = user_b
  )
  and exists (
    select 1
    from public.follows
    where follower_id = user_b and following_id = user_a
  );
$$;

create or replace function public.is_thread_member(selected_thread_id uuid, selected_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_thread_members
    where thread_id = selected_thread_id and user_id = selected_user_id
  );
$$;

create or replace function public.thread_peer_user_id(selected_thread_id uuid, selected_user_id uuid default auth.uid())
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select user_id
  from public.chat_thread_members
  where thread_id = selected_thread_id
    and user_id <> selected_user_id
  limit 1;
$$;

create or replace function public.can_message_user(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and target_user_id is not null
    and auth.uid() <> target_user_id;
$$;

create or replace function public.sync_contacts(entries jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  delete from public.contact_sync_entries
  where owner_id = viewer;

  if coalesce(jsonb_array_length(entries), 0) = 0 then
    return;
  end if;

  insert into public.contact_sync_entries (
    owner_id,
    display_name,
    phone_hash,
    phone_last4,
    matched_user_id
  )
  select
    viewer,
    item.display_name,
    item.phone_hash,
    item.phone_last4,
    profiles.id
  from jsonb_to_recordset(entries) as item(display_name text, phone_hash text, phone_last4 text)
  left join public.profiles
    on public.profiles.phone_hash = item.phone_hash
   and public.profiles.id <> viewer;
end;
$$;

create or replace function public.upsert_direct_thread(target_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
  direct_key text;
  resolved_thread_id uuid;
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  if viewer = target_user_id then
    raise exception 'You cannot start a direct thread with yourself';
  end if;

  direct_key := case
    when viewer::text < target_user_id::text then viewer::text || ':' || target_user_id::text
    else target_user_id::text || ':' || viewer::text
  end;

  select id
  into resolved_thread_id
  from public.chat_threads
  where direct_thread_key = direct_key;

  if resolved_thread_id is null then
    insert into public.chat_threads (direct_thread_key, thread_kind, created_by)
    values (
      direct_key,
      'follow',
      viewer
    )
    returning id into resolved_thread_id;
  end if;

  insert into public.chat_thread_members (thread_id, user_id)
  values
    (resolved_thread_id, viewer),
    (resolved_thread_id, target_user_id)
  on conflict do nothing;

  return resolved_thread_id;
end;
$$;

create or replace function public.mark_thread_read(selected_thread_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.chat_thread_members
  set last_read_at = timezone('utc', now())
  where thread_id = selected_thread_id and user_id = auth.uid();
$$;

create or replace function public.get_inbox_threads()
returns table (
  thread_id uuid,
  thread_kind text,
  last_message_preview text,
  last_message_at timestamptz,
  last_message_sender_id uuid,
  unread_count integer,
  peer_id uuid,
  peer_name text,
  peer_username text,
  peer_avatar_path text,
  is_contact boolean,
  is_mutual_follow boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    threads.id as thread_id,
    threads.thread_kind,
    threads.last_message_preview,
    threads.last_message_at,
    threads.last_message_sender_id,
    coalesce(unread.unread_count, 0)::integer as unread_count,
    peer.user_id as peer_id,
    profiles.full_name as peer_name,
    profiles.username as peer_username,
    profiles.avatar_path as peer_avatar_path,
    exists (
      select 1
      from public.contact_sync_entries
      where owner_id = auth.uid() and matched_user_id = profiles.id
    ) as is_contact,
    public.is_mutual_follow(auth.uid(), profiles.id) as is_mutual_follow
  from public.chat_threads as threads
  join public.chat_thread_members as me
    on me.thread_id = threads.id
   and me.user_id = auth.uid()
  join public.chat_thread_members as peer
    on peer.thread_id = threads.id
   and peer.user_id <> auth.uid()
  join public.profiles
    on public.profiles.id = peer.user_id
  left join lateral (
    select count(*) as unread_count
    from public.chat_messages
    where thread_id = threads.id
      and sender_id <> auth.uid()
      and created_at > coalesce(me.last_read_at, to_timestamp(0))
  ) as unread on true
  order by coalesce(threads.last_message_at, threads.created_at) desc;
$$;

create or replace function public.get_thread_detail(selected_thread_id uuid)
returns table (
  thread_id uuid,
  thread_kind text,
  peer_id uuid,
  peer_name text,
  peer_username text,
  peer_avatar_path text,
  is_contact boolean,
  is_mutual_follow boolean,
  can_message boolean,
  peer_last_read_at timestamptz,
  peer_last_seen_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    threads.id as thread_id,
    threads.thread_kind,
    profiles.id as peer_id,
    profiles.full_name as peer_name,
    profiles.username as peer_username,
    profiles.avatar_path as peer_avatar_path,
    exists (
      select 1
      from public.contact_sync_entries
      where owner_id = auth.uid() and matched_user_id = profiles.id
    ) as is_contact,
    public.is_mutual_follow(auth.uid(), profiles.id) as is_mutual_follow,
    public.can_message_user(profiles.id) as can_message,
    peer.last_read_at as peer_last_read_at,
    profiles.last_seen_at as peer_last_seen_at
  from public.chat_threads as threads
  join public.chat_thread_members as me
    on me.thread_id = threads.id
   and me.user_id = auth.uid()
  join public.chat_thread_members as peer
    on peer.thread_id = threads.id
   and peer.user_id <> auth.uid()
  join public.profiles
    on public.profiles.id = peer.user_id
  where threads.id = selected_thread_id;
$$;

create or replace function public.get_contact_matches()
returns table (
  profile_id uuid,
  full_name text,
  username text,
  avatar_path text,
  contact_name text,
  phone_last4 text,
  existing_thread_id uuid,
  is_mutual_follow boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with viewer as (
    select auth.uid() as id
  )
  select
    profiles.id as profile_id,
    profiles.full_name,
    profiles.username,
    profiles.avatar_path,
    contacts.display_name as contact_name,
    contacts.phone_last4,
    threads.id as existing_thread_id,
    public.is_mutual_follow((select id from viewer), profiles.id) as is_mutual_follow
  from public.contact_sync_entries as contacts
  join public.profiles
    on public.profiles.id = contacts.matched_user_id
  left join public.chat_threads as threads
    on threads.direct_thread_key = case
      when (select id from viewer)::text < public.profiles.id::text
        then (select id from viewer)::text || ':' || public.profiles.id::text
      else public.profiles.id::text || ':' || (select id from viewer)::text
    end
  where contacts.owner_id = (select id from viewer)
  order by contacts.display_name asc;
$$;

create or replace function public.get_people_directory()
returns table (
  profile_id uuid,
  full_name text,
  username text,
  avatar_path text,
  is_following boolean,
  followed_by boolean,
  is_mutual_follow boolean,
  is_contact boolean,
  existing_thread_id uuid
)
language sql
stable
security definer
set search_path = public
as $$
  with viewer as (
    select auth.uid() as id
  )
  select
    profiles.id as profile_id,
    profiles.full_name,
    profiles.username,
    profiles.avatar_path,
    outgoing.follower_id is not null as is_following,
    incoming.follower_id is not null as followed_by,
    coalesce(outgoing.follower_id is not null and incoming.follower_id is not null, false) as is_mutual_follow,
    contacts.matched_user_id is not null as is_contact,
    threads.id as existing_thread_id
  from public.profiles
  left join public.follows as outgoing
    on outgoing.follower_id = (select id from viewer)
   and outgoing.following_id = public.profiles.id
  left join public.follows as incoming
    on incoming.follower_id = public.profiles.id
   and incoming.following_id = (select id from viewer)
  left join public.contact_sync_entries as contacts
    on contacts.owner_id = (select id from viewer)
   and contacts.matched_user_id = public.profiles.id
  left join public.chat_threads as threads
    on threads.direct_thread_key = case
      when (select id from viewer)::text < public.profiles.id::text
        then (select id from viewer)::text || ':' || public.profiles.id::text
      else public.profiles.id::text || ':' || (select id from viewer)::text
    end
  where public.profiles.id <> (select id from viewer)
  order by
    contacts.matched_user_id desc,
    (outgoing.follower_id is not null and incoming.follower_id is not null) desc,
    public.profiles.full_name asc;
$$;

grant usage on schema public to authenticated;
grant select, update on public.profiles to authenticated;
grant insert on public.profiles to authenticated;
grant select, insert, delete on public.follows to authenticated;
grant select, insert, update, delete on public.posts to authenticated;
grant select, insert, delete on public.post_likes to authenticated;
grant select, insert, update, delete on public.post_comments to authenticated;
grant select, insert, update, delete on public.contact_sync_entries to authenticated;
grant select on public.chat_threads to authenticated;
grant select on public.chat_thread_members to authenticated;
grant select, insert, update on public.chat_messages to authenticated;
grant select, insert on public.chat_message_hides to authenticated;
grant execute on function public.is_thread_member(uuid, uuid) to authenticated;
grant execute on function public.thread_peer_user_id(uuid, uuid) to authenticated;
grant execute on function public.can_message_user(uuid) to authenticated;
grant execute on function public.sync_contacts(jsonb) to authenticated;
grant execute on function public.upsert_direct_thread(uuid) to authenticated;
grant execute on function public.mark_thread_read(uuid) to authenticated;
grant execute on function public.acknowledge_incoming_messages(uuid) to authenticated;
grant execute on function public.get_inbox_threads() to authenticated;
grant execute on function public.get_thread_detail(uuid) to authenticated;
grant execute on function public.get_contact_matches() to authenticated;
grant execute on function public.get_people_directory() to authenticated;
grant execute on function public.get_thread_messages(uuid) to authenticated;
grant execute on function public.get_thread_messages_page(uuid, integer, timestamptz) to authenticated;
grant execute on function public.hide_chat_message(uuid) to authenticated;
grant execute on function public.delete_chat_message_for_everyone(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.follows enable row level security;
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.contact_sync_entries enable row level security;
alter table public.chat_threads enable row level security;
alter table public.chat_thread_members enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_message_hides enable row level security;

drop policy if exists "Profiles are readable to signed-in users" on public.profiles;
create policy "Profiles are readable to signed-in users"
on public.profiles
for select
to authenticated
using (true);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
on public.profiles
for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
on public.profiles
for insert
to authenticated
with check (auth.uid() = id);

drop policy if exists "Follows are readable to signed-in users" on public.follows;
create policy "Follows are readable to signed-in users"
on public.follows
for select
to authenticated
using (true);

drop policy if exists "Users can follow from their own account" on public.follows;
create policy "Users can follow from their own account"
on public.follows
for insert
to authenticated
with check (auth.uid() = follower_id);

drop policy if exists "Users can unfollow from their own account" on public.follows;
create policy "Users can unfollow from their own account"
on public.follows
for delete
to authenticated
using (auth.uid() = follower_id);

drop policy if exists "Posts are readable to signed-in users" on public.posts;
create policy "Posts are readable to signed-in users"
on public.posts
for select
to authenticated
using (true);

drop policy if exists "Users can insert their own posts" on public.posts;
create policy "Users can insert their own posts"
on public.posts
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can update their own posts" on public.posts;
create policy "Users can update their own posts"
on public.posts
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own posts" on public.posts;
create policy "Users can delete their own posts"
on public.posts
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Post likes are readable to signed-in users" on public.post_likes;
create policy "Post likes are readable to signed-in users"
on public.post_likes
for select
to authenticated
using (true);

drop policy if exists "Users can like posts from their own account" on public.post_likes;
create policy "Users can like posts from their own account"
on public.post_likes
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can remove their own likes" on public.post_likes;
create policy "Users can remove their own likes"
on public.post_likes
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Post comments are readable to signed-in users" on public.post_comments;
create policy "Post comments are readable to signed-in users"
on public.post_comments
for select
to authenticated
using (true);

drop policy if exists "Users can add their own post comments" on public.post_comments;
create policy "Users can add their own post comments"
on public.post_comments
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can update their own post comments" on public.post_comments;
create policy "Users can update their own post comments"
on public.post_comments
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own post comments" on public.post_comments;
create policy "Users can delete their own post comments"
on public.post_comments
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users manage their own synced contacts" on public.contact_sync_entries;
create policy "Users manage their own synced contacts"
on public.contact_sync_entries
for all
to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

drop policy if exists "Thread members can read their threads" on public.chat_threads;
create policy "Thread members can read their threads"
on public.chat_threads
for select
to authenticated
using (public.is_thread_member(id));

drop policy if exists "Thread members can read thread membership" on public.chat_thread_members;
create policy "Thread members can read thread membership"
on public.chat_thread_members
for select
to authenticated
using (public.is_thread_member(thread_id));

drop policy if exists "Thread members can read messages" on public.chat_messages;
create policy "Thread members can read messages"
on public.chat_messages
for select
to authenticated
using (public.is_thread_member(thread_id));

drop policy if exists "Thread members can send messages" on public.chat_messages;
create policy "Thread members can send messages"
on public.chat_messages
for insert
to authenticated
with check (
  sender_id = auth.uid()
  and public.is_thread_member(thread_id)
  and public.can_message_user(public.thread_peer_user_id(thread_id))
);

drop policy if exists "Users can soft delete their own messages" on public.chat_messages;
create policy "Users can soft delete their own messages"
on public.chat_messages
for update
to authenticated
using (
  sender_id = auth.uid()
  and deleted_at is null
)
with check (
  sender_id = auth.uid()
  and deleted_at is not null
);

drop policy if exists "Users manage their own message hides" on public.chat_message_hides;
create policy "Users manage their own message hides"
on public.chat_message_hides
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

insert into storage.buckets (id, name, public)
values ('chat-media', 'chat-media', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('post-media', 'post-media', false)
on conflict (id) do nothing;

drop policy if exists "Signed-in users can view post media" on storage.objects;
create policy "Signed-in users can view post media"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'post-media'
);

drop policy if exists "Users can upload post media" on storage.objects;
create policy "Users can upload post media"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'post-media'
  and split_part(name, '/', 1) = auth.uid()::text
);

drop policy if exists "Users can delete their own post media" on storage.objects;
create policy "Users can delete their own post media"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'post-media'
  and split_part(name, '/', 1) = auth.uid()::text
);

drop policy if exists "Chat members can view media" on storage.objects;
create policy "Chat members can view media"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'chat-media'
  and public.is_thread_member(split_part(name, '/', 1)::uuid)
);

drop policy if exists "Chat members can upload media" on storage.objects;
create policy "Chat members can upload media"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'chat-media'
  and public.is_thread_member(split_part(name, '/', 1)::uuid)
);

drop policy if exists "Chat members can delete media" on storage.objects;
create policy "Chat members can delete media"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'chat-media'
  and public.is_thread_member(split_part(name, '/', 1)::uuid)
);

do $$
begin
  begin
    alter publication supabase_realtime add table public.chat_messages;
  exception
    when duplicate_object then null;
  end;

  begin
    alter publication supabase_realtime add table public.chat_threads;
  exception
    when duplicate_object then null;
  end;

  begin
    alter publication supabase_realtime add table public.chat_thread_members;
  exception
    when duplicate_object then null;
  end;

  begin
    alter publication supabase_realtime add table public.posts;
  exception
    when duplicate_object then null;
  end;

  begin
    alter publication supabase_realtime add table public.post_comments;
  exception
    when duplicate_object then null;
  end;

  begin
    alter publication supabase_realtime add table public.post_likes;
  exception
    when duplicate_object then null;
  end;

  begin
    alter publication supabase_realtime add table public.profiles;
  exception
    when duplicate_object then null;
  end;
end;
$$;

-- ============================================================
-- VOICE SPACES
-- ============================================================

create table if not exists public.voice_spaces (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  status text not null default 'live' check (status in ('live', 'ended')),
  is_public boolean not null default true,
  participant_count integer not null default 0 check (participant_count >= 0),
  started_at timestamptz not null default timezone('utc', now()),
  ended_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint voice_spaces_title_check check (nullif(btrim(title), '') is not null)
);

create index if not exists voice_spaces_status_started_idx
on public.voice_spaces (status, started_at desc);

create index if not exists voice_spaces_host_idx
on public.voice_spaces (host_id);

drop trigger if exists set_voice_spaces_updated_at on public.voice_spaces;
create trigger set_voice_spaces_updated_at
before update on public.voice_spaces
for each row
execute function public.set_updated_at();

create table if not exists public.voice_space_participants (
  space_id uuid not null references public.voice_spaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'listener' check (role in ('host', 'speaker', 'listener')),
  is_muted boolean not null default true,
  hand_raised boolean not null default false,
  joined_at timestamptz not null default timezone('utc', now()),
  primary key (space_id, user_id)
);

create index if not exists voice_space_participants_space_idx
on public.voice_space_participants (space_id, role);

create index if not exists voice_space_participants_user_idx
on public.voice_space_participants (user_id);

-- Keeps participant_count in sync
create or replace function public.refresh_voice_space_participant_count()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  target_space_id uuid := coalesce(
    case tg_op when 'DELETE' then old.space_id else new.space_id end,
    old.space_id
  );
begin
  update public.voice_spaces
  set participant_count = (
    select count(*)::integer
    from public.voice_space_participants
    where space_id = target_space_id
  )
  where id = target_space_id;

  return coalesce(new, old);
end;
$$;

drop trigger if exists on_voice_space_participant_changed on public.voice_space_participants;
create trigger on_voice_space_participant_changed
after insert or delete on public.voice_space_participants
for each row
execute function public.refresh_voice_space_participant_count();

-- Join a space (idempotent upsert as listener)
create or replace function public.join_voice_space(p_space_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
  space_status text;
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  select status into space_status
  from public.voice_spaces
  where id = p_space_id;

  if space_status is null then
    raise exception 'Space not found';
  end if;

  if space_status = 'ended' then
    raise exception 'This space has ended';
  end if;

  insert into public.voice_space_participants (space_id, user_id, role, is_muted, hand_raised)
  values (p_space_id, viewer, 'listener', true, false)
  on conflict (space_id, user_id) do nothing;
end;
$$;

-- Leave a space
create or replace function public.leave_voice_space(p_space_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
  viewer_role text;
  remaining integer;
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  select role into viewer_role
  from public.voice_space_participants
  where space_id = p_space_id and user_id = viewer;

  delete from public.voice_space_participants
  where space_id = p_space_id and user_id = viewer;

  select count(*)::integer into remaining
  from public.voice_space_participants
  where space_id = p_space_id;

  -- Host leaving or last person → end the space
  if viewer_role = 'host' or remaining = 0 then
    update public.voice_spaces
    set status = 'ended', ended_at = timezone('utc', now())
    where id = p_space_id;
  end if;
end;
$$;

-- End a space (host only)
create or replace function public.end_voice_space(p_space_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
  space_host uuid;
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  select host_id into space_host
  from public.voice_spaces
  where id = p_space_id;

  if space_host is null then
    raise exception 'Space not found';
  end if;

  if space_host <> viewer then
    raise exception 'Only the host can end the space';
  end if;

  update public.voice_spaces
  set status = 'ended', ended_at = timezone('utc', now())
  where id = p_space_id;

  delete from public.voice_space_participants
  where space_id = p_space_id;
end;
$$;

-- Helper: check if user is a participant
create or replace function public.is_space_participant(p_space_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.voice_space_participants
    where space_id = p_space_id and user_id = p_user_id
  );
$$;

-- Helper: check if user is the host
create or replace function public.is_space_host(p_space_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.voice_spaces
    where id = p_space_id and host_id = p_user_id
  );
$$;

-- Grants
grant select, insert on public.voice_spaces to authenticated;
grant select, insert, update, delete on public.voice_space_participants to authenticated;
grant execute on function public.join_voice_space(uuid) to authenticated;
grant execute on function public.leave_voice_space(uuid) to authenticated;
grant execute on function public.end_voice_space(uuid) to authenticated;
grant execute on function public.is_space_participant(uuid, uuid) to authenticated;
grant execute on function public.is_space_host(uuid, uuid) to authenticated;

-- RLS
alter table public.voice_spaces enable row level security;
alter table public.voice_space_participants enable row level security;

drop policy if exists "Live public spaces are readable to all authenticated users" on public.voice_spaces;
create policy "Live public spaces are readable to all authenticated users"
on public.voice_spaces
for select
to authenticated
using (is_public = true or host_id = auth.uid() or public.is_space_participant(id));

drop policy if exists "Users can create their own voice spaces" on public.voice_spaces;
create policy "Users can create their own voice spaces"
on public.voice_spaces
for insert
to authenticated
with check (host_id = auth.uid());

drop policy if exists "Host can update their own voice space" on public.voice_spaces;
create policy "Host can update their own voice space"
on public.voice_spaces
for update
to authenticated
using (host_id = auth.uid())
with check (host_id = auth.uid());

drop policy if exists "Space participants can read participant list" on public.voice_space_participants;
create policy "Space participants can read participant list"
on public.voice_space_participants
for select
to authenticated
using (public.is_space_participant(space_id) or public.is_space_host(space_id));

drop policy if exists "Participants can manage own row" on public.voice_space_participants;
create policy "Participants can manage own row"
on public.voice_space_participants
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

drop policy if exists "Host can manage all participants" on public.voice_space_participants;
create policy "Host can manage all participants"
on public.voice_space_participants
for all
to authenticated
using (public.is_space_host(space_id))
with check (public.is_space_host(space_id));

-- Realtime
do $$
begin
  begin
    alter publication supabase_realtime add table public.voice_spaces;
  exception
    when duplicate_object then null;
  end;

  begin
    alter publication supabase_realtime add table public.voice_space_participants;
  exception
    when duplicate_object then null;
  end;
end;
$$;

-- ============================================================
-- VOICE CALLS (1-to-1)
-- ============================================================

create table if not exists public.voice_calls (
  id uuid primary key default gen_random_uuid(),
  caller_id uuid not null references public.profiles (id) on delete cascade,
  callee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'ringing' check (status in ('ringing', 'active', 'declined', 'missed', 'ended')),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint voice_calls_different_users_check check (caller_id <> callee_id)
);

create index if not exists voice_calls_callee_status_idx
on public.voice_calls (callee_id, status, created_at desc);

create index if not exists voice_calls_caller_idx
on public.voice_calls (caller_id);

drop trigger if exists set_voice_calls_updated_at on public.voice_calls;
create trigger set_voice_calls_updated_at
before update on public.voice_calls
for each row
execute function public.set_updated_at();

-- Initiate a voice call
create or replace function public.initiate_voice_call(p_callee_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  call_id uuid;
  can_contact boolean;
begin
  if caller is null then
    raise exception 'Authentication required';
  end if;

  if caller = p_callee_id then
    raise exception 'You cannot call yourself';
  end if;

  -- Check if caller can message callee (they follow each other or are contacts)
  can_contact := public.can_message_user(p_callee_id);
  if not can_contact then
    raise exception 'You cannot call this user. You must follow each other or be contacts.';
  end if;

  -- Insert the new call
  insert into public.voice_calls (caller_id, callee_id, status)
  values (caller, p_callee_id, 'ringing')
  returning id into call_id;

  return call_id;
end;
$$;

-- Answer or decline a call
create or replace function public.respond_to_voice_call(
  p_call_id uuid,
  p_accept boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
  call_callee uuid;
  call_status text;
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  select callee_id, status into call_callee, call_status
  from public.voice_calls
  where id = p_call_id;

  if call_callee is null then
    raise exception 'Call not found';
  end if;

  if call_callee <> viewer then
    raise exception 'You are not the recipient of this call';
  end if;

  if call_status <> 'ringing' then
    raise exception 'Call cannot be answered - invalid status';
  end if;

  if p_accept then
    update public.voice_calls
    set status = 'active', started_at = timezone('utc', now())
    where id = p_call_id;
  else
    update public.voice_calls
    set status = 'declined', ended_at = timezone('utc', now())
    where id = p_call_id;
  end if;
end;
$$;

-- End an active call
create or replace function public.end_voice_call(p_call_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
  call_caller uuid;
  call_callee uuid;
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  select caller_id, callee_id into call_caller, call_callee
  from public.voice_calls
  where id = p_call_id;

  if call_caller is null then
    raise exception 'Call not found';
  end if;

  -- Only caller or callee can end the call
  if viewer <> call_caller and viewer <> call_callee then
    raise exception 'You are not part of this call';
  end if;

  update public.voice_calls
  set status = 'ended', ended_at = timezone('utc', now())
  where id = p_call_id;
end;
$$;

-- Mark a ringing call as missed (internal function, called after timeout)
create or replace function public.mark_call_missed(p_call_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.voice_calls
  set status = 'missed', ended_at = timezone('utc', now())
  where id = p_call_id and status = 'ringing';
end;
$$;

-- Permissions
grant select, insert on public.voice_calls to authenticated;
grant update on public.voice_calls to authenticated;
grant execute on function public.initiate_voice_call(uuid) to authenticated;
grant execute on function public.respond_to_voice_call(uuid, boolean) to authenticated;
grant execute on function public.end_voice_call(uuid) to authenticated;
grant execute on function public.mark_call_missed(uuid) to authenticated;

-- RLS
alter table public.voice_calls enable row level security;

drop policy if exists "Users can read their own calls" on public.voice_calls;
create policy "Users can read their own calls"
on public.voice_calls
for select
to authenticated
using (caller_id = auth.uid() or callee_id = auth.uid());

drop policy if exists "Users can initiate calls" on public.voice_calls;
create policy "Users can initiate calls"
on public.voice_calls
for insert
to authenticated
with check (caller_id = auth.uid());

drop policy if exists "Participants can update calls" on public.voice_calls;
create policy "Participants can update calls"
on public.voice_calls
for update
to authenticated
using (caller_id = auth.uid() or callee_id = auth.uid())
with check (caller_id = auth.uid() or callee_id = auth.uid());

-- Realtime
do $$
begin
  begin
    alter publication supabase_realtime add table public.voice_calls;
  exception
    when duplicate_object then null;
  end;
end;
$$;

-- ============================================================
-- STORIES
-- ============================================================

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  image_path text not null,
  image_bucket text default 'story-media',
  expires_at timestamptz not null default (now() + interval '24 hours'),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists stories_user_idx on public.stories (user_id);
create index if not exists stories_expires_at_idx on public.stories (expires_at);

alter table public.stories enable row level security;

create policy "Stories are readable to signed-in users"
on public.stories for select to authenticated
using (expires_at > now());

create policy "Users can insert their own stories"
on public.stories for insert to authenticated
with check (auth.uid() = user_id);

create policy "Users can delete their own stories"
on public.stories for delete to authenticated
using (auth.uid() = user_id);

-- Storage for stories
insert into storage.buckets (id, name, public)
values ('story-media', 'story-media', false)
on conflict (id) do nothing;

create policy "Signed-in users can view story media"
on storage.objects for select to authenticated
using (bucket_id = 'story-media');

create policy "Users can upload story media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'story-media'
  and split_part(name, '/', 1) = auth.uid()::text
);

create policy "Users can delete their own story media"
on storage.objects for delete to authenticated
using (
  bucket_id = 'story-media'
  and split_part(name, '/', 1) = auth.uid()::text
);

-- Realtime for stories
do $$
begin
  begin
    alter publication supabase_realtime add table public.stories;
  exception
    when duplicate_object then null;
  end;
end;
$$;

alter table public.chat_messages
  add column if not exists reply_to_message_id uuid
  references public.chat_messages (id) on delete set null;

alter table public.chat_messages
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.profiles (id) on delete set null;

create table if not exists public.chat_message_hides (
  message_id uuid not null references public.chat_messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  hidden_at timestamptz not null default timezone('utc', now()),
  primary key (message_id, user_id)
);

create index if not exists chat_message_hides_user_idx
on public.chat_message_hides (user_id, message_id);

alter table public.chat_message_hides enable row level security;

drop policy if exists "Users manage their own message hides" on public.chat_message_hides;
create policy "Users manage their own message hides"
on public.chat_message_hides
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

alter table public.chat_messages
  drop constraint if exists chat_messages_body_or_media_check;

alter table public.chat_messages
  add constraint chat_messages_body_or_media_check
  check (
    deleted_at is not null
    or nullif(btrim(coalesce(body, '')), '') is not null
    or media_path is not null
  );



-- ============================================================
-- SOURCE: supabase/user-presence-migration.sql
-- ============================================================
-- User online / last-seen support for chat headers.

alter table public.profiles
  add column if not exists last_seen_at timestamptz;

-- PostgreSQL cannot change a function's return type with CREATE OR REPLACE.
drop function if exists public.get_thread_detail(uuid);

create function public.get_thread_detail(selected_thread_id uuid)
returns table (
  thread_id uuid,
  thread_kind text,
  peer_id uuid,
  peer_name text,
  peer_username text,
  peer_avatar_path text,
  is_contact boolean,
  is_mutual_follow boolean,
  can_message boolean,
  peer_last_read_at timestamptz,
  peer_last_seen_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    threads.id as thread_id,
    threads.thread_kind,
    profiles.id as peer_id,
    profiles.full_name as peer_name,
    profiles.username as peer_username,
    profiles.avatar_path as peer_avatar_path,
    exists (
      select 1
      from public.contact_sync_entries
      where owner_id = auth.uid() and matched_user_id = profiles.id
    ) as is_contact,
    public.is_mutual_follow(auth.uid(), profiles.id) as is_mutual_follow,
    public.can_message_user(profiles.id) as can_message,
    peer.last_read_at as peer_last_read_at,
    profiles.last_seen_at as peer_last_seen_at
  from public.chat_threads as threads
  join public.chat_thread_members as me
    on me.thread_id = threads.id
   and me.user_id = auth.uid()
  join public.chat_thread_members as peer
    on peer.thread_id = threads.id
   and peer.user_id <> auth.uid()
  join public.profiles
    on public.profiles.id = peer.user_id
  where threads.id = selected_thread_id;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;


-- ============================================================
-- SOURCE: supabase/message-receipts-migration.sql
-- ============================================================
-- Message delivery receipts (WhatsApp-style ticks)
-- Run in Supabase SQL editor if your project was created before this migration.

alter table public.chat_messages
add column if not exists delivered_at timestamptz;

create index if not exists chat_messages_thread_delivered_idx
on public.chat_messages (thread_id, delivered_at)
where delivered_at is null;

create or replace function public.acknowledge_incoming_messages(selected_thread_id uuid default null)
returns void
language sql
security definer
set search_path = public
as $$
  update public.chat_messages as m
  set delivered_at = timezone('utc', now())
  where m.sender_id <> auth.uid()
    and m.delivered_at is null
    and public.is_thread_member(m.thread_id, auth.uid())
    and (selected_thread_id is null or m.thread_id = selected_thread_id);
$$;

grant execute on function public.acknowledge_incoming_messages(uuid) to authenticated;

drop function if exists public.get_thread_detail(uuid);

create or replace function public.get_thread_detail(selected_thread_id uuid)
returns table (
  thread_id uuid,
  thread_kind text,
  peer_id uuid,
  peer_name text,
  peer_username text,
  peer_avatar_path text,
  is_contact boolean,
  is_mutual_follow boolean,
  can_message boolean,
  peer_last_read_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    threads.id as thread_id,
    threads.thread_kind,
    profiles.id as peer_id,
    profiles.full_name as peer_name,
    profiles.username as peer_username,
    profiles.avatar_path as peer_avatar_path,
    exists (
      select 1
      from public.contact_sync_entries
      where owner_id = auth.uid() and matched_user_id = profiles.id
    ) as is_contact,
    public.is_mutual_follow(auth.uid(), profiles.id) as is_mutual_follow,
    public.can_message_user(profiles.id) as can_message,
    peer.last_read_at as peer_last_read_at
  from public.chat_threads as threads
  join public.chat_thread_members as me
    on me.thread_id = threads.id
   and me.user_id = auth.uid()
  join public.chat_thread_members as peer
    on peer.thread_id = threads.id
   and peer.user_id <> auth.uid()
  join public.profiles
    on public.profiles.id = peer.user_id
  where threads.id = selected_thread_id;
$$;

grant execute on function public.get_thread_detail(uuid) to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'chat_thread_members'
  ) then
    alter publication supabase_realtime add table public.chat_thread_members;
  end if;
end $$;


-- ============================================================
-- SOURCE: supabase/open-messaging-migration.sql
-- ============================================================
-- Allow any signed-in user to message any other user (no follow/contact requirement).

create or replace function public.can_message_user(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and target_user_id is not null
    and auth.uid() <> target_user_id;
$$;

create or replace function public.upsert_direct_thread(target_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
  direct_key text;
  resolved_thread_id uuid;
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  if viewer = target_user_id then
    raise exception 'You cannot start a direct thread with yourself';
  end if;

  direct_key := case
    when viewer::text < target_user_id::text then viewer::text || ':' || target_user_id::text
    else target_user_id::text || ':' || viewer::text
  end;

  select id
  into resolved_thread_id
  from public.chat_threads
  where direct_thread_key = direct_key;

  if resolved_thread_id is null then
    insert into public.chat_threads (direct_thread_key, thread_kind, created_by)
    values (
      direct_key,
      'follow',
      viewer
    )
    returning id into resolved_thread_id;
  end if;

  insert into public.chat_thread_members (thread_id, user_id)
  values
    (resolved_thread_id, viewer),
    (resolved_thread_id, target_user_id)
  on conflict do nothing;

  return resolved_thread_id;
end;
$$;


-- ============================================================
-- SOURCE: supabase/chat-messages-pagination-migration.sql
-- ============================================================
-- Paginated thread messages: load the newest page first, older pages on demand.

create or replace function public.get_thread_messages_page(
  selected_thread_id uuid,
  page_limit integer default 30,
  before_created_at timestamptz default null
)
returns table (
  id uuid,
  thread_id uuid,
  sender_id uuid,
  body text,
  media_path text,
  media_bucket text,
  media_mime_type text,
  created_at timestamptz,
  delivered_at timestamptz,
  reply_to_message_id uuid,
  deleted_at timestamptz,
  deleted_by uuid
)
language sql
stable
security invoker
set search_path = public
as $$
  with filtered as (
    select
      m.id,
      m.thread_id,
      m.sender_id,
      m.body,
      m.media_path,
      m.media_bucket,
      m.media_mime_type,
      m.created_at,
      m.delivered_at,
      m.reply_to_message_id,
      m.deleted_at,
      m.deleted_by
    from public.chat_messages as m
    where m.thread_id = selected_thread_id
      and public.is_thread_member(m.thread_id, auth.uid())
      and not exists (
        select 1
        from public.chat_message_hides as h
        where h.message_id = m.id
          and h.user_id = auth.uid()
      )
      and (
        before_created_at is null
        or m.created_at < before_created_at
      )
    order by m.created_at desc
    limit greatest(page_limit, 1) + 1
  )
  select *
  from filtered
  order by created_at asc;
$$;

grant execute on function public.get_thread_messages_page(uuid, integer, timestamptz) to authenticated;


-- ============================================================
-- SOURCE: supabase/voice-calls-migration.sql
-- ============================================================
-- ============================================================
-- VOICE CALLS (1-to-1)
-- Run this in Supabase Dashboard → SQL Editor
-- ============================================================

create table if not exists public.voice_calls (
  id uuid primary key default gen_random_uuid(),
  caller_id uuid not null references public.profiles (id) on delete cascade,
  callee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'ringing' check (status in ('ringing', 'active', 'declined', 'missed', 'ended')),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint voice_calls_different_users_check check (caller_id <> callee_id)
);

create index if not exists voice_calls_callee_status_idx
on public.voice_calls (callee_id, status, created_at desc);

create index if not exists voice_calls_caller_idx
on public.voice_calls (caller_id);

drop trigger if exists set_voice_calls_updated_at on public.voice_calls;
create trigger set_voice_calls_updated_at
before update on public.voice_calls
for each row
execute function public.set_updated_at();

-- Initiate a voice call
create or replace function public.initiate_voice_call(p_callee_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  call_id uuid;
  can_contact boolean;
begin
  if caller is null then
    raise exception 'Authentication required';
  end if;

  if caller = p_callee_id then
    raise exception 'You cannot call yourself';
  end if;

  can_contact := public.can_message_user(p_callee_id);
  if not can_contact then
    raise exception 'You cannot call this user. You must follow each other or be contacts.';
  end if;

  insert into public.voice_calls (caller_id, callee_id, status)
  values (caller, p_callee_id, 'ringing')
  returning id into call_id;

  return call_id;
end;
$$;

-- Answer or decline a call
create or replace function public.respond_to_voice_call(
  p_call_id uuid,
  p_accept boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
  call_callee uuid;
  call_status text;
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  select callee_id, status into call_callee, call_status
  from public.voice_calls
  where id = p_call_id;

  if call_callee is null then
    raise exception 'Call not found';
  end if;

  if call_callee <> viewer then
    raise exception 'You are not the recipient of this call';
  end if;

  if call_status <> 'ringing' then
    raise exception 'Call cannot be answered - invalid status';
  end if;

  if p_accept then
    update public.voice_calls
    set status = 'active', started_at = timezone('utc', now())
    where id = p_call_id;
  else
    update public.voice_calls
    set status = 'declined', ended_at = timezone('utc', now())
    where id = p_call_id;
  end if;
end;
$$;

-- End an active call
create or replace function public.end_voice_call(p_call_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
  call_caller uuid;
  call_callee uuid;
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  select caller_id, callee_id into call_caller, call_callee
  from public.voice_calls
  where id = p_call_id;

  if call_caller is null then
    raise exception 'Call not found';
  end if;

  if viewer <> call_caller and viewer <> call_callee then
    raise exception 'You are not part of this call';
  end if;

  update public.voice_calls
  set status = 'ended', ended_at = timezone('utc', now())
  where id = p_call_id;
end;
$$;

-- Mark a ringing call as missed
create or replace function public.mark_call_missed(p_call_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.voice_calls
  set status = 'missed', ended_at = timezone('utc', now())
  where id = p_call_id and status = 'ringing';
end;
$$;

-- Permissions
grant select, insert on public.voice_calls to authenticated;
grant update on public.voice_calls to authenticated;
grant execute on function public.initiate_voice_call(uuid) to authenticated;
grant execute on function public.respond_to_voice_call(uuid, boolean) to authenticated;
grant execute on function public.end_voice_call(uuid) to authenticated;
grant execute on function public.mark_call_missed(uuid) to authenticated;

-- RLS
alter table public.voice_calls enable row level security;

drop policy if exists "Users can read their own calls" on public.voice_calls;
create policy "Users can read their own calls"
on public.voice_calls
for select
to authenticated
using (caller_id = auth.uid() or callee_id = auth.uid());

drop policy if exists "Users can initiate calls" on public.voice_calls;
create policy "Users can initiate calls"
on public.voice_calls
for insert
to authenticated
with check (caller_id = auth.uid());

drop policy if exists "Participants can update calls" on public.voice_calls;
create policy "Participants can update calls"
on public.voice_calls
for update
to authenticated
using (caller_id = auth.uid() or callee_id = auth.uid())
with check (caller_id = auth.uid() or callee_id = auth.uid());

-- Realtime
do $$
begin
  begin
    alter publication supabase_realtime add table public.voice_calls;
  exception
    when duplicate_object then null;
  end;
end;
$$;


-- ============================================================
-- SOURCE: supabase/clerk-auth-migration.sql
-- ============================================================
-- Clerk auth bridge: link Clerk users to existing profile rows.

alter table public.profiles
  drop constraint if exists profiles_id_fkey;

alter table public.profiles
  add column if not exists clerk_user_id text;

create unique index if not exists profiles_clerk_user_id_key
  on public.profiles (clerk_user_id)
  where clerk_user_id is not null;

create or replace function public.upsert_clerk_profile(
  p_clerk_user_id text,
  p_full_name text,
  p_username text,
  p_phone_number text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  resolved_id uuid;
  normalized_username text;
begin
  if coalesce(trim(p_clerk_user_id), '') = '' then
    raise exception 'Clerk user id is required';
  end if;

  if coalesce(trim(p_phone_number), '') = '' then
    raise exception 'Phone number is required';
  end if;

  normalized_username := lower(regexp_replace(coalesce(nullif(trim(p_username), ''), 'user'), '[^a-z0-9_]+', '', 'g'));

  if normalized_username = '' then
    normalized_username := 'user';
  end if;

  select id
  into resolved_id
  from public.profiles
  where clerk_user_id = p_clerk_user_id
  limit 1;

  if resolved_id is null then
    select id
    into resolved_id
    from public.profiles
    where phone_number = p_phone_number
    limit 1;
  end if;

  if resolved_id is null then
    resolved_id := gen_random_uuid();

    insert into public.profiles (
      id,
      clerk_user_id,
      full_name,
      username,
      phone_number
    )
    values (
      resolved_id,
      p_clerk_user_id,
      coalesce(nullif(trim(p_full_name), ''), 'New user'),
      normalized_username,
      p_phone_number
    );
  else
    update public.profiles
    set
      clerk_user_id = p_clerk_user_id,
      full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
      username = case
        when username is null or username = '' then normalized_username
        else username
      end,
      phone_number = p_phone_number,
      updated_at = timezone('utc', now())
    where id = resolved_id;
  end if;

  return resolved_id;
end;
$$;

grant execute on function public.upsert_clerk_profile(text, text, text, text) to authenticated;
grant execute on function public.upsert_clerk_profile(text, text, text, text) to anon;


-- ============================================================
-- SOURCE: supabase/clerk-rls-migration.sql
-- ============================================================
-- Map Clerk JWT subjects to Supabase profile UUIDs for RLS and RPC functions.
-- Run after supabase/clerk-auth-migration.sql and configure Clerk as a Supabase third-party auth provider.

create or replace function public.requesting_profile_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select p.id
      from public.profiles p
      where p.clerk_user_id = nullif(auth.jwt() ->> 'sub', '')
      limit 1
    ),
    auth.uid()
  );
$$;

grant execute on function public.requesting_profile_id() to authenticated;
grant execute on function public.requesting_profile_id() to anon;

create or replace function public.is_thread_member(
  selected_thread_id uuid,
  selected_user_id uuid default public.requesting_profile_id()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_thread_members
    where thread_id = selected_thread_id and user_id = selected_user_id
  );
$$;

create or replace function public.thread_peer_user_id(
  selected_thread_id uuid,
  selected_user_id uuid default public.requesting_profile_id()
)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select user_id
  from public.chat_thread_members
  where thread_id = selected_thread_id
    and user_id <> selected_user_id
  limit 1;
$$;

create or replace function public.can_message_user(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.requesting_profile_id() is not null
    and target_user_id is not null
    and public.requesting_profile_id() <> target_user_id;
$$;

create or replace function public.sync_contacts(entries jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := public.requesting_profile_id();
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  delete from public.contact_sync_entries
  where owner_id = viewer;

  if coalesce(jsonb_array_length(entries), 0) = 0 then
    return;
  end if;

  insert into public.contact_sync_entries (
    owner_id,
    display_name,
    phone_hash,
    phone_last4,
    matched_user_id
  )
  select
    viewer,
    item.display_name,
    item.phone_hash,
    item.phone_last4,
    profiles.id
  from jsonb_to_recordset(entries) as item(display_name text, phone_hash text, phone_last4 text)
  left join public.profiles
    on public.profiles.phone_hash = item.phone_hash
   and public.profiles.id <> viewer;
end;
$$;

create or replace function public.upsert_direct_thread(target_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := public.requesting_profile_id();
  direct_key text;
  resolved_thread_id uuid;
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  if viewer = target_user_id then
    raise exception 'You cannot start a direct thread with yourself';
  end if;

  direct_key := case
    when viewer::text < target_user_id::text then viewer::text || ':' || target_user_id::text
    else target_user_id::text || ':' || viewer::text
  end;

  select id
  into resolved_thread_id
  from public.chat_threads
  where direct_thread_key = direct_key;

  if resolved_thread_id is null then
    insert into public.chat_threads (direct_thread_key, thread_kind, created_by)
    values (
      direct_key,
      'follow',
      viewer
    )
    returning id into resolved_thread_id;
  end if;

  insert into public.chat_thread_members (thread_id, user_id)
  values
    (resolved_thread_id, viewer),
    (resolved_thread_id, target_user_id)
  on conflict do nothing;

  return resolved_thread_id;
end;
$$;

create or replace function public.mark_thread_read(selected_thread_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.chat_thread_members
  set last_read_at = timezone('utc', now())
  where thread_id = selected_thread_id and user_id = public.requesting_profile_id();
$$;

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
on public.profiles
for update
to authenticated
using (public.requesting_profile_id() = id)
with check (public.requesting_profile_id() = id);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
on public.profiles
for insert
to authenticated
with check (public.requesting_profile_id() = id);

drop policy if exists "Users can follow from their own account" on public.follows;
create policy "Users can follow from their own account"
on public.follows
for insert
to authenticated
with check (public.requesting_profile_id() = follower_id);

drop policy if exists "Users can unfollow from their own account" on public.follows;
create policy "Users can unfollow from their own account"
on public.follows
for delete
to authenticated
using (public.requesting_profile_id() = follower_id);

drop policy if exists "Users can insert their own posts" on public.posts;
create policy "Users can insert their own posts"
on public.posts
for insert
to authenticated
with check (public.requesting_profile_id() = user_id);

drop policy if exists "Users can update their own posts" on public.posts;
create policy "Users can update their own posts"
on public.posts
for update
to authenticated
using (public.requesting_profile_id() = user_id)
with check (public.requesting_profile_id() = user_id);

drop policy if exists "Users can delete their own posts" on public.posts;
create policy "Users can delete their own posts"
on public.posts
for delete
to authenticated
using (public.requesting_profile_id() = user_id);

drop policy if exists "Users can like posts from their own account" on public.post_likes;
create policy "Users can like posts from their own account"
on public.post_likes
for insert
to authenticated
with check (public.requesting_profile_id() = user_id);

drop policy if exists "Users can remove their own likes" on public.post_likes;
create policy "Users can remove their own likes"
on public.post_likes
for delete
to authenticated
using (public.requesting_profile_id() = user_id);

drop policy if exists "Users can add their own post comments" on public.post_comments;
create policy "Users can add their own post comments"
on public.post_comments
for insert
to authenticated
with check (public.requesting_profile_id() = user_id);

drop policy if exists "Users can update their own post comments" on public.post_comments;
create policy "Users can update their own post comments"
on public.post_comments
for update
to authenticated
using (public.requesting_profile_id() = user_id)
with check (public.requesting_profile_id() = user_id);

drop policy if exists "Users can delete their own post comments" on public.post_comments;
create policy "Users can delete their own post comments"
on public.post_comments
for delete
to authenticated
using (public.requesting_profile_id() = user_id);

drop policy if exists "Users can insert their own chat messages" on public.chat_messages;
create policy "Users can insert their own chat messages"
on public.chat_messages
for insert
to authenticated
with check (
  sender_id = public.requesting_profile_id()
  and public.is_thread_member(thread_id, public.requesting_profile_id())
);

drop policy if exists "Users can update their own chat messages" on public.chat_messages;
create policy "Users can update their own chat messages"
on public.chat_messages
for update
to authenticated
using (
  sender_id = public.requesting_profile_id()
  and public.is_thread_member(thread_id, public.requesting_profile_id())
)
with check (
  sender_id = public.requesting_profile_id()
  and public.is_thread_member(thread_id, public.requesting_profile_id())
);

drop policy if exists "Users can read chat messages in their threads" on public.chat_messages;
create policy "Users can read chat messages in their threads"
on public.chat_messages
for select
to authenticated
using (public.is_thread_member(thread_id, public.requesting_profile_id()));

drop policy if exists "Users can read their thread memberships" on public.chat_thread_members;
create policy "Users can read their thread memberships"
on public.chat_thread_members
for select
to authenticated
using (user_id = public.requesting_profile_id());


-- ============================================================
-- SOURCE: supabase/skip-auth-dev-migration.sql
-- ============================================================
-- Dev skip-auth: load real Supabase data without Clerk sign-in.
-- Run this in the Supabase SQL editor for project dslbbaytvwhdkslpbzjq.

create table if not exists public.dev_skip_auth_settings (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default true,
  profile_id uuid references public.profiles (id) on delete set null
);

insert into public.dev_skip_auth_settings (id, enabled)
values (1, true)
on conflict (id) do update set enabled = excluded.enabled;

create or replace function public.is_skip_auth_enabled()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select enabled from public.dev_skip_auth_settings where id = 1),
    false
  );
$$;

create or replace function public.resolve_skip_auth_profile_id(
  p_requested_profile_id uuid default null
)
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  resolved uuid;
begin
  if not public.is_skip_auth_enabled() then
    return null;
  end if;

  if p_requested_profile_id is not null then
    select id
    into resolved
    from public.profiles
    where id = p_requested_profile_id
    limit 1;

    if resolved is not null then
      return resolved;
    end if;
  end if;

  select profile_id
  into resolved
  from public.dev_skip_auth_settings
  where id = 1;

  if resolved is not null then
    return resolved;
  end if;

  select id
  into resolved
  from public.profiles
  order by created_at asc
  limit 1;

  return resolved;
end;
$$;

create or replace function public.resolve_skip_auth_profile(
  p_requested_profile_id uuid default null
)
returns public.profiles
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  resolved_id uuid;
  result public.profiles;
begin
  resolved_id := public.resolve_skip_auth_profile_id(p_requested_profile_id);

  if resolved_id is null then
    return null;
  end if;

  select *
  into result
  from public.profiles
  where id = resolved_id;

  return result;
end;
$$;

create or replace function public.app_viewer_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select p.id
      from public.profiles p
      where p.clerk_user_id = nullif(auth.jwt() ->> 'sub', '')
      limit 1
    ),
    auth.uid(),
    case
      when public.is_skip_auth_enabled() then public.resolve_skip_auth_profile_id()
    end
  );
$$;

create or replace function public.requesting_profile_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select public.app_viewer_id();
$$;

-- PostgreSQL cannot change a function's return type with CREATE OR REPLACE.
drop function if exists public.get_inbox_threads();

create function public.get_inbox_threads()
returns table (
  thread_id uuid,
  thread_kind text,
  last_message_preview text,
  last_message_at timestamptz,
  last_message_sender_id uuid,
  unread_count integer,
  peer_id uuid,
  peer_name text,
  peer_username text,
  peer_avatar_path text,
  is_contact boolean,
  is_mutual_follow boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with viewer as (
    select public.app_viewer_id() as id
  )
  select
    threads.id as thread_id,
    threads.thread_kind,
    threads.last_message_preview,
    threads.last_message_at,
    threads.last_message_sender_id,
    coalesce(unread.unread_count, 0)::integer as unread_count,
    peer.user_id as peer_id,
    profiles.full_name as peer_name,
    profiles.username as peer_username,
    profiles.avatar_path as peer_avatar_path,
    exists (
      select 1
      from public.contact_sync_entries
      where owner_id = (select id from viewer) and matched_user_id = profiles.id
    ) as is_contact,
    public.is_mutual_follow((select id from viewer), profiles.id) as is_mutual_follow
  from public.chat_threads as threads
  join public.chat_thread_members as me
    on me.thread_id = threads.id
   and me.user_id = (select id from viewer)
  join public.chat_thread_members as peer
    on peer.thread_id = threads.id
   and peer.user_id <> (select id from viewer)
  join public.profiles
    on public.profiles.id = peer.user_id
  left join lateral (
    select count(*) as unread_count
    from public.chat_messages
    where thread_id = threads.id
      and sender_id <> (select id from viewer)
      and created_at > coalesce(me.last_read_at, to_timestamp(0))
  ) as unread on true
  where (select id from viewer) is not null
  order by coalesce(threads.last_message_at, threads.created_at) desc;
$$;

drop function if exists public.get_people_directory();

create function public.get_people_directory()
returns table (
  profile_id uuid,
  full_name text,
  username text,
  avatar_path text,
  is_following boolean,
  followed_by boolean,
  is_mutual_follow boolean,
  is_contact boolean,
  existing_thread_id uuid
)
language sql
stable
security definer
set search_path = public
as $$
  with viewer as (
    select public.app_viewer_id() as id
  )
  select
    profiles.id as profile_id,
    profiles.full_name,
    profiles.username,
    profiles.avatar_path,
    outgoing.follower_id is not null as is_following,
    incoming.follower_id is not null as followed_by,
    coalesce(outgoing.follower_id is not null and incoming.follower_id is not null, false) as is_mutual_follow,
    contacts.matched_user_id is not null as is_contact,
    threads.id as existing_thread_id
  from public.profiles
  left join public.follows as outgoing
    on outgoing.follower_id = (select id from viewer)
   and outgoing.following_id = public.profiles.id
  left join public.follows as incoming
    on incoming.follower_id = public.profiles.id
   and incoming.following_id = (select id from viewer)
  left join public.contact_sync_entries as contacts
    on contacts.owner_id = (select id from viewer)
   and contacts.matched_user_id = public.profiles.id
  left join public.chat_threads as threads
    on threads.direct_thread_key = case
      when (select id from viewer)::text < public.profiles.id::text
        then (select id from viewer)::text || ':' || public.profiles.id::text
      else public.profiles.id::text || ':' || (select id from viewer)::text
    end
  where (select id from viewer) is not null
    and public.profiles.id <> (select id from viewer)
  order by
    contacts.matched_user_id desc,
    (outgoing.follower_id is not null and incoming.follower_id is not null) desc,
    public.profiles.full_name asc;
$$;

drop function if exists public.get_contact_matches();

create function public.get_contact_matches()
returns table (
  profile_id uuid,
  full_name text,
  username text,
  avatar_path text,
  contact_name text,
  phone_last4 text,
  existing_thread_id uuid,
  is_mutual_follow boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with viewer as (
    select public.app_viewer_id() as id
  )
  select
    profiles.id as profile_id,
    profiles.full_name,
    profiles.username,
    profiles.avatar_path,
    contacts.display_name as contact_name,
    contacts.phone_last4,
    threads.id as existing_thread_id,
    public.is_mutual_follow((select id from viewer), profiles.id) as is_mutual_follow
  from public.contact_sync_entries as contacts
  join public.profiles
    on public.profiles.id = contacts.matched_user_id
  left join public.chat_threads as threads
    on threads.direct_thread_key = case
      when (select id from viewer)::text < public.profiles.id::text
        then (select id from viewer)::text || ':' || public.profiles.id::text
      else public.profiles.id::text || ':' || (select id from viewer)::text
    end
  where contacts.owner_id = (select id from viewer)
  order by contacts.display_name asc;
$$;

drop policy if exists "Skip auth dev read profiles" on public.profiles;
create policy "Skip auth dev read profiles"
on public.profiles
for select
to anon
using (public.is_skip_auth_enabled());

drop policy if exists "Skip auth dev read posts" on public.posts;
create policy "Skip auth dev read posts"
on public.posts
for select
to anon
using (public.is_skip_auth_enabled());

drop policy if exists "Skip auth dev read follows" on public.follows;
create policy "Skip auth dev read follows"
on public.follows
for select
to anon
using (public.is_skip_auth_enabled());

drop policy if exists "Skip auth dev read post likes" on public.post_likes;
create policy "Skip auth dev read post likes"
on public.post_likes
for select
to anon
using (public.is_skip_auth_enabled());

drop policy if exists "Skip auth dev read post comments" on public.post_comments;
create policy "Skip auth dev read post comments"
on public.post_comments
for select
to anon
using (public.is_skip_auth_enabled());

drop policy if exists "Skip auth dev read chat threads" on public.chat_threads;
create policy "Skip auth dev read chat threads"
on public.chat_threads
for select
to anon
using (
  public.is_skip_auth_enabled()
  and public.is_thread_member(id, public.resolve_skip_auth_profile_id())
);

drop policy if exists "Skip auth dev read thread members" on public.chat_thread_members;
create policy "Skip auth dev read thread members"
on public.chat_thread_members
for select
to anon
using (
  public.is_skip_auth_enabled()
  and public.is_thread_member(thread_id, public.resolve_skip_auth_profile_id())
);

drop policy if exists "Skip auth dev read chat messages" on public.chat_messages;
create policy "Skip auth dev read chat messages"
on public.chat_messages
for select
to anon
using (
  public.is_skip_auth_enabled()
  and public.is_thread_member(thread_id, public.resolve_skip_auth_profile_id())
);

drop policy if exists "Skip auth dev read contact sync" on public.contact_sync_entries;
create policy "Skip auth dev read contact sync"
on public.contact_sync_entries
for select
to anon
using (
  public.is_skip_auth_enabled()
  and owner_id = public.resolve_skip_auth_profile_id()
);

grant execute on function public.is_skip_auth_enabled() to anon, authenticated;
grant execute on function public.resolve_skip_auth_profile_id(uuid) to anon, authenticated;
grant execute on function public.resolve_skip_auth_profile(uuid) to anon, authenticated;
grant execute on function public.app_viewer_id() to anon, authenticated;
grant execute on function public.get_inbox_threads() to anon, authenticated;
grant execute on function public.get_people_directory() to anon, authenticated;
grant execute on function public.get_contact_matches() to anon, authenticated;

drop function if exists public.get_thread_detail(uuid);

create function public.get_thread_detail(selected_thread_id uuid)
returns table (
  thread_id uuid,
  thread_kind text,
  peer_id uuid,
  peer_name text,
  peer_username text,
  peer_avatar_path text,
  is_contact boolean,
  is_mutual_follow boolean,
  can_message boolean,
  peer_last_read_at timestamptz,
  peer_last_seen_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with viewer as (
    select public.app_viewer_id() as id
  )
  select
    threads.id as thread_id,
    threads.thread_kind,
    profiles.id as peer_id,
    profiles.full_name as peer_name,
    profiles.username as peer_username,
    profiles.avatar_path as peer_avatar_path,
    exists (
      select 1
      from public.contact_sync_entries
      where owner_id = (select id from viewer) and matched_user_id = profiles.id
    ) as is_contact,
    public.is_mutual_follow((select id from viewer), profiles.id) as is_mutual_follow,
    public.can_message_user(profiles.id) as can_message,
    peer.last_read_at as peer_last_read_at,
    profiles.last_seen_at as peer_last_seen_at
  from public.chat_threads as threads
  join public.chat_thread_members as me
    on me.thread_id = threads.id
   and me.user_id = (select id from viewer)
  join public.chat_thread_members as peer
    on peer.thread_id = threads.id
   and peer.user_id <> (select id from viewer)
  join public.profiles
    on public.profiles.id = peer.user_id
  where threads.id = selected_thread_id
    and (select id from viewer) is not null;
$$;

grant execute on function public.get_thread_detail(uuid) to anon, authenticated;


-- ============================================================
-- SOURCE: supabase/skip-auth-messaging-write-migration.sql
-- ============================================================
-- Allow skip-auth (anon) users to send, edit, and delete chat messages.
-- Run in Supabase SQL editor after skip-auth-dev-migration.sql.

create table if not exists public.chat_favourites (
  user_id uuid not null references public.profiles (id) on delete cascade,
  peer_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, peer_id),
  constraint chat_favourites_no_self check (user_id <> peer_id)
);

alter table public.chat_favourites enable row level security;

drop policy if exists "Skip auth dev read chat favourites" on public.chat_favourites;
create policy "Skip auth dev read chat favourites"
on public.chat_favourites
for select
to anon
using (
  public.is_skip_auth_enabled()
  and user_id = public.resolve_skip_auth_profile_id()
);

drop policy if exists "Skip auth dev write chat favourites" on public.chat_favourites;
create policy "Skip auth dev write chat favourites"
on public.chat_favourites
for all
to anon
using (
  public.is_skip_auth_enabled()
  and user_id = public.resolve_skip_auth_profile_id()
)
with check (
  public.is_skip_auth_enabled()
  and user_id = public.resolve_skip_auth_profile_id()
);

grant select, insert, delete on public.chat_favourites to anon, authenticated;

grant insert, update, delete on public.chat_messages to anon;

drop policy if exists "Skip auth dev delete own chat messages" on public.chat_messages;
create policy "Skip auth dev delete own chat messages"
on public.chat_messages
for delete
to anon
using (
  public.is_skip_auth_enabled()
  and sender_id = public.resolve_skip_auth_profile_id()
  and public.is_thread_member(
    thread_id,
    public.resolve_skip_auth_profile_id()
  )
);

drop policy if exists "Skip auth dev insert chat messages" on public.chat_messages;
create policy "Skip auth dev insert chat messages"
on public.chat_messages
for insert
to anon
with check (
  public.is_skip_auth_enabled()
  and sender_id = public.resolve_skip_auth_profile_id()
  and public.is_thread_member(
    thread_id,
    public.resolve_skip_auth_profile_id()
  )
);

drop policy if exists "Skip auth dev update own chat messages" on public.chat_messages;
create policy "Skip auth dev update own chat messages"
on public.chat_messages
for update
to anon
using (
  public.is_skip_auth_enabled()
  and sender_id = public.resolve_skip_auth_profile_id()
  and public.is_thread_member(
    thread_id,
    public.resolve_skip_auth_profile_id()
  )
)
with check (
  public.is_skip_auth_enabled()
  and sender_id = public.resolve_skip_auth_profile_id()
  and public.is_thread_member(
    thread_id,
    public.resolve_skip_auth_profile_id()
  )
);

drop policy if exists "Users can edit their own chat messages" on public.chat_messages;
create policy "Users can edit their own chat messages"
on public.chat_messages
for update
to authenticated
using (
  public.requesting_profile_id() = sender_id
  and deleted_at is null
)
with check (
  public.requesting_profile_id() = sender_id
  and deleted_at is null
);

create or replace function public.delete_chat_message_for_everyone(selected_message_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  msg record;
  viewer uuid := public.app_viewer_id();
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  select *
  into msg
  from public.chat_messages
  where id = selected_message_id;

  if not found then
    raise exception 'Message not found';
  end if;

  if msg.sender_id <> viewer then
    raise exception 'Only the sender can delete for everyone';
  end if;

  if not public.is_thread_member(msg.thread_id, viewer) then
    raise exception 'Not allowed';
  end if;

  delete from public.chat_messages
  where id = selected_message_id;

  perform public.refresh_thread_preview(msg.thread_id);
end;
$$;

create or replace function public.acknowledge_incoming_messages(
  selected_thread_id uuid default null
)
returns void
language sql
security definer
set search_path = public
as $$
  update public.chat_messages as m
  set delivered_at = timezone('utc', now())
  where m.sender_id <> public.app_viewer_id()
    and m.delivered_at is null
    and public.is_thread_member(m.thread_id, public.app_viewer_id())
    and (selected_thread_id is null or m.thread_id = selected_thread_id);
$$;

grant execute on function public.delete_chat_message_for_everyone(uuid) to anon, authenticated;
grant execute on function public.mark_thread_read(uuid) to anon, authenticated;
grant execute on function public.acknowledge_incoming_messages(uuid) to anon, authenticated;
grant execute on function public.get_thread_messages_page(uuid, integer, timestamptz) to anon, authenticated;

create or replace function public.send_chat_message(
  selected_thread_id uuid,
  message_body text,
  reply_to_message_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := public.app_viewer_id();
  trimmed text := nullif(trim(both from message_body), '');
  new_id uuid;
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  if trimmed is null then
    raise exception 'Message cannot be empty';
  end if;

  if not public.is_thread_member(selected_thread_id, viewer) then
    raise exception 'Not allowed';
  end if;

  insert into public.chat_messages (
    thread_id,
    sender_id,
    body,
    reply_to_message_id
  )
  values (
    selected_thread_id,
    viewer,
    trimmed,
    reply_to_message_id
  )
  returning id into new_id;

  return new_id;
end;
$$;

create or replace function public.edit_chat_message(
  selected_message_id uuid,
  message_body text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := public.app_viewer_id();
  trimmed text := nullif(trim(both from message_body), '');
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  if trimmed is null then
    raise exception 'Message cannot be empty';
  end if;

  update public.chat_messages
  set body = trimmed
  where id = selected_message_id
    and sender_id = viewer
    and deleted_at is null;

  if not found then
    raise exception 'Unable to edit this message';
  end if;
end;
$$;

grant execute on function public.send_chat_message(uuid, text, uuid) to anon, authenticated;
grant execute on function public.edit_chat_message(uuid, text) to anon, authenticated;

-- Fix message pagination for skip-auth (auth.uid() is null for anon).
create or replace function public.get_thread_messages_page(
  selected_thread_id uuid,
  page_limit integer default 30,
  before_created_at timestamptz default null
)
returns table (
  id uuid,
  thread_id uuid,
  sender_id uuid,
  body text,
  media_path text,
  media_bucket text,
  media_mime_type text,
  created_at timestamptz,
  delivered_at timestamptz,
  reply_to_message_id uuid,
  deleted_at timestamptz,
  deleted_by uuid
)
language sql
stable
security definer
set search_path = public
as $$
  with viewer as (
    select public.app_viewer_id() as id
  ),
  filtered as (
    select
      m.id,
      m.thread_id,
      m.sender_id,
      m.body,
      m.media_path,
      m.media_bucket,
      m.media_mime_type,
      m.created_at,
      m.delivered_at,
      m.reply_to_message_id,
      m.deleted_at,
      m.deleted_by
    from public.chat_messages as m
    where m.thread_id = selected_thread_id
      and (select id from viewer) is not null
      and public.is_thread_member(m.thread_id, (select id from viewer))
      and not exists (
        select 1
        from public.chat_message_hides as h
        where h.message_id = m.id
          and h.user_id = (select id from viewer)
      )
      and (
        before_created_at is null
        or m.created_at < before_created_at
      )
    order by m.created_at desc
    limit greatest(page_limit, 1) + 1
  )
  select *
  from filtered
  order by created_at asc;
$$;

-- Ensure inbox includes follower/favourite flags for message filters.
drop function if exists public.get_inbox_threads();

create function public.get_inbox_threads()
returns table (
  thread_id uuid,
  thread_kind text,
  last_message_preview text,
  last_message_at timestamptz,
  last_message_sender_id uuid,
  unread_count integer,
  peer_id uuid,
  peer_name text,
  peer_username text,
  peer_avatar_path text,
  is_contact boolean,
  is_mutual_follow boolean,
  followed_by boolean,
  is_favourite boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with viewer as (
    select public.app_viewer_id() as id
  )
  select
    threads.id as thread_id,
    threads.thread_kind,
    threads.last_message_preview,
    threads.last_message_at,
    threads.last_message_sender_id,
    coalesce(unread.unread_count, 0)::integer as unread_count,
    peer.user_id as peer_id,
    profiles.full_name as peer_name,
    profiles.username as peer_username,
    profiles.avatar_path as peer_avatar_path,
    exists (
      select 1
      from public.contact_sync_entries
      where owner_id = (select id from viewer) and matched_user_id = profiles.id
    ) as is_contact,
    public.is_mutual_follow((select id from viewer), profiles.id) as is_mutual_follow,
    exists (
      select 1
      from public.follows
      where follower_id = peer.user_id
        and following_id = (select id from viewer)
    ) as followed_by,
    exists (
      select 1
      from public.chat_favourites
      where user_id = (select id from viewer)
        and peer_id = peer.user_id
    ) as is_favourite
  from public.chat_threads as threads
  join public.chat_thread_members as me
    on me.thread_id = threads.id
   and me.user_id = (select id from viewer)
  join public.chat_thread_members as peer
    on peer.thread_id = threads.id
   and peer.user_id <> (select id from viewer)
  join public.profiles
    on public.profiles.id = peer.user_id
  left join lateral (
    select count(*) as unread_count
    from public.chat_messages
    where thread_id = threads.id
      and sender_id <> (select id from viewer)
      and created_at > coalesce(me.last_read_at, to_timestamp(0))
  ) as unread on true
  where (select id from viewer) is not null
  order by
    exists (
      select 1
      from public.chat_favourites
      where user_id = (select id from viewer)
        and peer_id = peer.user_id
    ) desc,
    coalesce(threads.last_message_at, threads.created_at) desc;
$$;

grant execute on function public.get_inbox_threads() to anon, authenticated;

-- Allow soft-deleted rows to clear body/media (legacy rows) and hard deletes.
alter table public.chat_messages
  drop constraint if exists chat_messages_body_or_media_check;

alter table public.chat_messages
  add constraint chat_messages_body_or_media_check
  check (
    deleted_at is not null
    or nullif(btrim(coalesce(body, '')), '') is not null
    or media_path is not null
  );


-- ============================================================
-- SOURCE: supabase/chat-favourites-migration.sql
-- ============================================================
-- Chat favourites + inbox filters (All / Unread / Followers / Favourite).
-- Run in Supabase SQL editor after skip-auth-dev-migration.sql.

create table if not exists public.chat_favourites (
  user_id uuid not null references public.profiles (id) on delete cascade,
  peer_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, peer_id),
  constraint chat_favourites_no_self check (user_id <> peer_id)
);

create index if not exists chat_favourites_user_idx
on public.chat_favourites (user_id, created_at desc);

alter table public.chat_favourites enable row level security;

drop policy if exists "Users manage their chat favourites" on public.chat_favourites;
create policy "Users manage their chat favourites"
on public.chat_favourites
for all
to authenticated
using (public.requesting_profile_id() = user_id)
with check (public.requesting_profile_id() = user_id);

drop policy if exists "Skip auth dev read chat favourites" on public.chat_favourites;
create policy "Skip auth dev read chat favourites"
on public.chat_favourites
for select
to anon
using (
  public.is_skip_auth_enabled()
  and user_id = public.resolve_skip_auth_profile_id()
);

drop policy if exists "Skip auth dev write chat favourites" on public.chat_favourites;
create policy "Skip auth dev write chat favourites"
on public.chat_favourites
for all
to anon
using (
  public.is_skip_auth_enabled()
  and user_id = public.resolve_skip_auth_profile_id()
)
with check (
  public.is_skip_auth_enabled()
  and user_id = public.resolve_skip_auth_profile_id()
);

grant select, insert, delete on public.chat_favourites to authenticated;
grant select, insert, delete on public.chat_favourites to anon;

drop function if exists public.get_inbox_threads();

create function public.get_inbox_threads()
returns table (
  thread_id uuid,
  thread_kind text,
  last_message_preview text,
  last_message_at timestamptz,
  last_message_sender_id uuid,
  unread_count integer,
  peer_id uuid,
  peer_name text,
  peer_username text,
  peer_avatar_path text,
  is_contact boolean,
  is_mutual_follow boolean,
  followed_by boolean,
  is_favourite boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with viewer as (
    select public.app_viewer_id() as id
  )
  select
    threads.id as thread_id,
    threads.thread_kind,
    threads.last_message_preview,
    threads.last_message_at,
    threads.last_message_sender_id,
    coalesce(unread.unread_count, 0)::integer as unread_count,
    peer.user_id as peer_id,
    profiles.full_name as peer_name,
    profiles.username as peer_username,
    profiles.avatar_path as peer_avatar_path,
    exists (
      select 1
      from public.contact_sync_entries
      where owner_id = (select id from viewer) and matched_user_id = profiles.id
    ) as is_contact,
    public.is_mutual_follow((select id from viewer), profiles.id) as is_mutual_follow,
    exists (
      select 1
      from public.follows
      where follower_id = peer.user_id
        and following_id = (select id from viewer)
    ) as followed_by,
    exists (
      select 1
      from public.chat_favourites
      where user_id = (select id from viewer)
        and peer_id = peer.user_id
    ) as is_favourite
  from public.chat_threads as threads
  join public.chat_thread_members as me
    on me.thread_id = threads.id
   and me.user_id = (select id from viewer)
  join public.chat_thread_members as peer
    on peer.thread_id = threads.id
   and peer.user_id <> (select id from viewer)
  join public.profiles
    on public.profiles.id = peer.user_id
  left join lateral (
    select count(*) as unread_count
    from public.chat_messages
    where thread_id = threads.id
      and sender_id <> (select id from viewer)
      and created_at > coalesce(me.last_read_at, to_timestamp(0))
  ) as unread on true
  where (select id from viewer) is not null
  order by
    exists (
      select 1
      from public.chat_favourites
      where user_id = (select id from viewer)
        and peer_id = peer.user_id
    ) desc,
    coalesce(threads.last_message_at, threads.created_at) desc;
$$;

grant execute on function public.get_inbox_threads() to anon, authenticated;


-- ============================================================
-- SOURCE: supabase/fix-message-delete-migration.sql
-- ============================================================
-- Fix message delete: permanently remove rows instead of soft-delete with null body.
-- Run in Supabase SQL editor if delete shows:
--   chat_messages_body_or_media_check violation

alter table public.chat_messages
  drop constraint if exists chat_messages_body_or_media_check;

alter table public.chat_messages
  add constraint chat_messages_body_or_media_check
  check (
    deleted_at is not null
    or nullif(btrim(coalesce(body, '')), '') is not null
    or media_path is not null
  );

create or replace function public.delete_chat_message_for_everyone(selected_message_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  msg record;
  viewer uuid := public.app_viewer_id();
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  select *
  into msg
  from public.chat_messages
  where id = selected_message_id;

  if not found then
    raise exception 'Message not found';
  end if;

  if msg.sender_id <> viewer then
    raise exception 'Only the sender can delete for everyone';
  end if;

  if not public.is_thread_member(msg.thread_id, viewer) then
    raise exception 'Not allowed';
  end if;

  delete from public.chat_messages
  where id = selected_message_id;

  perform public.refresh_thread_preview(msg.thread_id);
end;
$$;

grant execute on function public.delete_chat_message_for_everyone(uuid) to anon, authenticated;

grant delete on public.chat_messages to anon;

drop policy if exists "Skip auth dev delete own chat messages" on public.chat_messages;
create policy "Skip auth dev delete own chat messages"
on public.chat_messages
for delete
to anon
using (
  public.is_skip_auth_enabled()
  and sender_id = public.resolve_skip_auth_profile_id()
  and public.is_thread_member(
    thread_id,
    public.resolve_skip_auth_profile_id()
  )
);

