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
