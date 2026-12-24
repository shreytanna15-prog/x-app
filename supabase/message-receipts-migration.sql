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
