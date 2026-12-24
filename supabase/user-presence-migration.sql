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
