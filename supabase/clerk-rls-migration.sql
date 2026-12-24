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
