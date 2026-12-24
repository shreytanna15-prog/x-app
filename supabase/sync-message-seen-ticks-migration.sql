-- Migration: Sync message seen ticks and delivery status for inbox threads
-- Drops and recreates public.get_inbox_threads() with peer_last_read_at and last_message_delivered_at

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
  is_favourite boolean,
  last_message_delivered_at timestamptz,
  peer_last_read_at timestamptz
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
    ) as is_favourite,
    last_msg.delivered_at as last_message_delivered_at,
    peer.last_read_at as peer_last_read_at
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
    select delivered_at
    from public.chat_messages
    where thread_id = threads.id
    order by created_at desc
    limit 1
  ) as last_msg on true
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
