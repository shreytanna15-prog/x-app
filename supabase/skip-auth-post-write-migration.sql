-- Allow skip-auth (anon) users to create posts, upload post media, like,
-- comment, repost, and follow other accounts.
-- Run in the Supabase SQL editor AFTER skip-auth-dev-migration.sql.
-- Works alongside skip-auth-messaging-write-migration.sql (chat) and
-- post-reposts-migration.sql (reposts).

-- ============================================================
-- 1. Fix repost RPCs so they work when auth.uid() is null (anon/skip-auth).
--    auth.uid() is null for the anon role, so fall back to app_viewer_id()
--    which resolves through the skip-auth profile when skip-auth is enabled.
-- ============================================================

create or replace function public.toggle_post_repost(p_post_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := public.app_viewer_id();
  existing record;
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  select id into existing
  from public.post_reposts
  where post_id = p_post_id and user_id = viewer;

  if found then
    delete from public.post_reposts
    where post_id = p_post_id and user_id = viewer;

    return jsonb_build_object(
      'reposted', false,
      'repost_count', (select repost_count from public.posts where id = p_post_id)
    );
  else
    insert into public.post_reposts (post_id, user_id)
    values (p_post_id, viewer);

    return jsonb_build_object(
      'reposted', true,
      'repost_count', (select repost_count from public.posts where id = p_post_id)
    );
  end if;
end;
$$;

create or replace function public.repost_with_comment(p_post_id uuid, p_comment text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := public.app_viewer_id();
  new_repost_id uuid;
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  insert into public.post_reposts (post_id, user_id, comment)
  values (p_post_id, viewer, nullif(btrim(p_comment), ''))
  on conflict (post_id, user_id) do update
    set comment = nullif(btrim(p_comment), ''),
        created_at = timezone('utc', now())
  returning id into new_repost_id;

  return jsonb_build_object(
    'repost_id', new_repost_id,
    'reposted', true,
    'repost_count', (select repost_count from public.posts where id = p_post_id)
  );
end;
$$;

create or replace function public.has_reposted(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.post_reposts
    where post_id = p_post_id and user_id = public.app_viewer_id()
  );
$$;

grant execute on function public.toggle_post_repost(uuid) to anon, authenticated;
grant execute on function public.repost_with_comment(uuid, text) to anon, authenticated;
grant execute on function public.has_reposted(uuid) to anon, authenticated;

-- ============================================================
-- 2. Base table grants for the anon role (skip-auth dev only)
-- ============================================================

grant insert, update, delete on public.posts to anon;
grant insert, delete on public.post_likes to anon;
grant insert, update, delete on public.post_comments to anon;
grant insert, delete on public.follows to anon;
grant update on public.profiles to anon;
grant select, insert, delete on public.post_reposts to anon;
grant select, insert, delete on storage.objects to anon;

-- ============================================================
-- 3. RLS write policies for anon, gated behind skip-auth
-- ============================================================

drop policy if exists "Skip auth dev update own profile" on public.profiles;
create policy "Skip auth dev update own profile"
on public.profiles
for update
to anon
using (
  public.is_skip_auth_enabled()
  and id = public.resolve_skip_auth_profile_id()
)
with check (
  public.is_skip_auth_enabled()
  and id = public.resolve_skip_auth_profile_id()
);

drop policy if exists "Skip auth dev insert own posts" on public.posts;
create policy "Skip auth dev insert own posts"
on public.posts
for insert
to anon
with check (
  public.is_skip_auth_enabled()
  and user_id = public.resolve_skip_auth_profile_id()
);

drop policy if exists "Skip auth dev update own posts" on public.posts;
create policy "Skip auth dev update own posts"
on public.posts
for update
to anon
using (
  public.is_skip_auth_enabled()
  and user_id = public.resolve_skip_auth_profile_id()
)
with check (
  public.is_skip_auth_enabled()
  and user_id = public.resolve_skip_auth_profile_id()
);

drop policy if exists "Skip auth dev delete own posts" on public.posts;
create policy "Skip auth dev delete own posts"
on public.posts
for delete
to anon
using (
  public.is_skip_auth_enabled()
  and user_id = public.resolve_skip_auth_profile_id()
);

drop policy if exists "Skip auth dev like posts" on public.post_likes;
create policy "Skip auth dev like posts"
on public.post_likes
for insert
to anon
with check (
  public.is_skip_auth_enabled()
  and user_id = public.resolve_skip_auth_profile_id()
);

drop policy if exists "Skip auth dev remove own likes" on public.post_likes;
create policy "Skip auth dev remove own likes"
on public.post_likes
for delete
to anon
using (
  public.is_skip_auth_enabled()
  and user_id = public.resolve_skip_auth_profile_id()
);

drop policy if exists "Skip auth dev add own post comments" on public.post_comments;
create policy "Skip auth dev add own post comments"
on public.post_comments
for insert
to anon
with check (
  public.is_skip_auth_enabled()
  and user_id = public.resolve_skip_auth_profile_id()
);

drop policy if exists "Skip auth dev update own post comments" on public.post_comments;
create policy "Skip auth dev update own post comments"
on public.post_comments
for update
to anon
using (
  public.is_skip_auth_enabled()
  and user_id = public.resolve_skip_auth_profile_id()
)
with check (
  public.is_skip_auth_enabled()
  and user_id = public.resolve_skip_auth_profile_id()
);

drop policy if exists "Skip auth dev delete own post comments" on public.post_comments;
create policy "Skip auth dev delete own post comments"
on public.post_comments
for delete
to anon
using (
  public.is_skip_auth_enabled()
  and user_id = public.resolve_skip_auth_profile_id()
);

drop policy if exists "Skip auth dev follow from own account" on public.follows;
create policy "Skip auth dev follow from own account"
on public.follows
for insert
to anon
with check (
  public.is_skip_auth_enabled()
  and follower_id = public.resolve_skip_auth_profile_id()
);

drop policy if exists "Skip auth dev unfollow from own account" on public.follows;
create policy "Skip auth dev unfollow from own account"
on public.follows
for delete
to anon
using (
  public.is_skip_auth_enabled()
  and follower_id = public.resolve_skip_auth_profile_id()
);

-- ============================================================
-- 4. Repost read access for anon (repost state shows in the feed)
-- ============================================================

drop policy if exists "Skip auth dev read post reposts" on public.post_reposts;
create policy "Skip auth dev read post reposts"
on public.post_reposts
for select
to anon
using (public.is_skip_auth_enabled());

drop policy if exists "Skip auth dev write own reposts" on public.post_reposts;
create policy "Skip auth dev write own reposts"
on public.post_reposts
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

-- ============================================================
-- 5. Storage: skip-auth users need post-media upload/view/delete
-- ============================================================

drop policy if exists "Skip auth dev can view post media" on storage.objects;
create policy "Skip auth dev can view post media"
on storage.objects
for select
to anon
using (
  public.is_skip_auth_enabled()
  and bucket_id = 'post-media'
);

drop policy if exists "Skip auth dev can upload post media" on storage.objects;
create policy "Skip auth dev can upload post media"
on storage.objects
for insert
to anon
with check (
  public.is_skip_auth_enabled()
  and bucket_id = 'post-media'
  and split_part(name, '/', 1) = public.resolve_skip_auth_profile_id()::text
);

drop policy if exists "Skip auth dev can delete their own post media" on storage.objects;
create policy "Skip auth dev can delete their own post media"
on storage.objects
for delete
to anon
using (
  public.is_skip_auth_enabled()
  and bucket_id = 'post-media'
  and split_part(name, '/', 1) = public.resolve_skip_auth_profile_id()::text
);