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
