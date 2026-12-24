-- ============================================================
-- SYNC STALE MIGRATIONS
-- Project: dslbbaytvwhdkslpbzjq (or new project)
-- Applies:
--   1. Post reposts (post_reposts table, posts.repost_count column, triggers, RPCs)
--   2. Skip-auth post & post-media write permissions (RLS policies for anon + authenticated)
-- ============================================================

-- ------------------------------------------------------------
-- 1. POST REPOSTS TABLE & REPOST_COUNT COLUMN
-- ------------------------------------------------------------

create table if not exists public.post_reposts (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  comment text,
  created_at timestamptz not null default timezone('utc', now()),
  unique (post_id, user_id)
);

create index if not exists post_reposts_user_idx
on public.post_reposts (user_id, created_at desc);

create index if not exists post_reposts_post_idx
on public.post_reposts (post_id);

-- Add repost_count column to posts
alter table public.posts add column if not exists repost_count integer not null default 0 check (repost_count >= 0);

-- Keep repost_count in sync
create or replace function public.refresh_post_repost_count()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  target_post_id uuid := coalesce(new.post_id, old.post_id);
begin
  update public.posts
  set repost_count = (
    select count(*)::integer
    from public.post_reposts
    where post_id = target_post_id
  )
  where id = target_post_id;

  return coalesce(new, old);
end;
$$;

drop trigger if exists on_post_repost_changed on public.post_reposts;
create trigger on_post_repost_changed
after insert or delete on public.post_reposts
for each row
execute function public.refresh_post_repost_count();

-- Toggle repost: works for both authenticated and skip-auth via app_viewer_id()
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

-- Repost with comment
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

-- Check if user has reposted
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

-- Grants for post_reposts
grant select, insert, delete on public.post_reposts to authenticated, anon;
grant execute on function public.toggle_post_repost(uuid) to authenticated, anon;
grant execute on function public.repost_with_comment(uuid, text) to authenticated, anon;
grant execute on function public.has_reposted(uuid) to authenticated, anon;

-- RLS for post_reposts
alter table public.post_reposts enable row level security;

drop policy if exists "Post reposts are readable to signed-in users" on public.post_reposts;
create policy "Post reposts are readable to signed-in users"
on public.post_reposts
for select
to authenticated, anon
using (true);

drop policy if exists "Users can repost from their own account" on public.post_reposts;
create policy "Users can repost from their own account"
on public.post_reposts
for insert
to authenticated, anon
with check (
  auth.uid() = user_id
  or (public.is_skip_auth_enabled() and user_id = public.resolve_skip_auth_profile_id())
);

drop policy if exists "Users can remove their own reposts" on public.post_reposts;
create policy "Users can remove their own reposts"
on public.post_reposts
for delete
to authenticated, anon
using (
  auth.uid() = user_id
  or (public.is_skip_auth_enabled() and user_id = public.resolve_skip_auth_profile_id())
);

drop policy if exists "Users can update their own reposts" on public.post_reposts;
create policy "Users can update their own reposts"
on public.post_reposts
for update
to authenticated, anon
using (
  auth.uid() = user_id
  or (public.is_skip_auth_enabled() and user_id = public.resolve_skip_auth_profile_id())
)
with check (
  auth.uid() = user_id
  or (public.is_skip_auth_enabled() and user_id = public.resolve_skip_auth_profile_id())
);

-- Realtime publication
do $$
begin
  begin
    alter publication supabase_realtime add table public.post_reposts;
  exception
    when duplicate_object then null;
  end;
end;
$$;

-- ------------------------------------------------------------
-- 2. SKIP-AUTH (DEV) WRITE PERMISSIONS & RLS POLICIES (ANON + AUTHENTICATED)
-- ------------------------------------------------------------

-- Grants for both anon and authenticated
grant select, insert, update, delete on public.posts to anon, authenticated;
grant select, insert, delete on public.post_likes to anon, authenticated;
grant select, insert, update, delete on public.post_comments to anon, authenticated;
grant select, insert, delete on public.follows to anon, authenticated;
grant select, update on public.profiles to anon, authenticated;
grant select, insert, update, delete on storage.objects to anon, authenticated;

-- Profiles RLS
drop policy if exists "Skip auth dev update own profile" on public.profiles;
create policy "Skip auth dev update own profile"
on public.profiles
for update
to anon, authenticated
using (
  public.is_skip_auth_enabled()
  and (id = public.resolve_skip_auth_profile_id() or id = auth.uid())
)
with check (
  public.is_skip_auth_enabled()
  and (id = public.resolve_skip_auth_profile_id() or id = auth.uid())
);

-- Posts RLS
drop policy if exists "Skip auth dev insert own posts" on public.posts;
create policy "Skip auth dev insert own posts"
on public.posts
for insert
to anon, authenticated
with check (
  public.is_skip_auth_enabled()
  and (user_id = public.resolve_skip_auth_profile_id() or user_id = auth.uid())
);

drop policy if exists "Skip auth dev update own posts" on public.posts;
create policy "Skip auth dev update own posts"
on public.posts
for update
to anon, authenticated
using (
  public.is_skip_auth_enabled()
  and (user_id = public.resolve_skip_auth_profile_id() or user_id = auth.uid())
)
with check (
  public.is_skip_auth_enabled()
  and (user_id = public.resolve_skip_auth_profile_id() or user_id = auth.uid())
);

drop policy if exists "Skip auth dev delete own posts" on public.posts;
create policy "Skip auth dev delete own posts"
on public.posts
for delete
to anon, authenticated
using (
  public.is_skip_auth_enabled()
  and (user_id = public.resolve_skip_auth_profile_id() or user_id = auth.uid())
);

-- Likes RLS
drop policy if exists "Skip auth dev like posts" on public.post_likes;
create policy "Skip auth dev like posts"
on public.post_likes
for insert
to anon, authenticated
with check (
  public.is_skip_auth_enabled()
  and (user_id = public.resolve_skip_auth_profile_id() or user_id = auth.uid())
);

drop policy if exists "Skip auth dev remove own likes" on public.post_likes;
create policy "Skip auth dev remove own likes"
on public.post_likes
for delete
to anon, authenticated
using (
  public.is_skip_auth_enabled()
  and (user_id = public.resolve_skip_auth_profile_id() or user_id = auth.uid())
);

-- Comments RLS
drop policy if exists "Skip auth dev add own post comments" on public.post_comments;
create policy "Skip auth dev add own post comments"
on public.post_comments
for insert
to anon, authenticated
with check (
  public.is_skip_auth_enabled()
  and (user_id = public.resolve_skip_auth_profile_id() or user_id = auth.uid())
);

drop policy if exists "Skip auth dev update own post comments" on public.post_comments;
create policy "Skip auth dev update own post comments"
on public.post_comments
for update
to anon, authenticated
using (
  public.is_skip_auth_enabled()
  and (user_id = public.resolve_skip_auth_profile_id() or user_id = auth.uid())
)
with check (
  public.is_skip_auth_enabled()
  and (user_id = public.resolve_skip_auth_profile_id() or user_id = auth.uid())
);

drop policy if exists "Skip auth dev delete own post comments" on public.post_comments;
create policy "Skip auth dev delete own post comments"
on public.post_comments
for delete
to anon, authenticated
using (
  public.is_skip_auth_enabled()
  and (user_id = public.resolve_skip_auth_profile_id() or user_id = auth.uid())
);

-- Follows RLS
drop policy if exists "Skip auth dev follow from own account" on public.follows;
create policy "Skip auth dev follow from own account"
on public.follows
for insert
to anon, authenticated
with check (
  public.is_skip_auth_enabled()
  and (follower_id = public.resolve_skip_auth_profile_id() or follower_id = auth.uid())
);

drop policy if exists "Skip auth dev unfollow from own account" on public.follows;
create policy "Skip auth dev unfollow from own account"
on public.follows
for delete
to anon, authenticated
using (
  public.is_skip_auth_enabled()
  and (follower_id = public.resolve_skip_auth_profile_id() or follower_id = auth.uid())
);

-- Reposts RLS
drop policy if exists "Skip auth dev read post reposts" on public.post_reposts;
create policy "Skip auth dev read post reposts"
on public.post_reposts
for select
to anon, authenticated
using (public.is_skip_auth_enabled() or true);

drop policy if exists "Skip auth dev write own reposts" on public.post_reposts;
create policy "Skip auth dev write own reposts"
on public.post_reposts
for all
to anon, authenticated
using (
  public.is_skip_auth_enabled()
  and (user_id = public.resolve_skip_auth_profile_id() or user_id = auth.uid())
)
with check (
  public.is_skip_auth_enabled()
  and (user_id = public.resolve_skip_auth_profile_id() or user_id = auth.uid())
);

-- Storage RLS (post-media bucket)
drop policy if exists "Skip auth dev can view post media" on storage.objects;
create policy "Skip auth dev can view post media"
on storage.objects
for select
to anon, authenticated
using (
  public.is_skip_auth_enabled()
  and bucket_id = 'post-media'
);

drop policy if exists "Skip auth dev can upload post media" on storage.objects;
create policy "Skip auth dev can upload post media"
on storage.objects
for insert
to anon, authenticated
with check (
  public.is_skip_auth_enabled()
  and bucket_id = 'post-media'
  and (
    split_part(name, '/', 1) = public.resolve_skip_auth_profile_id()::text
    or split_part(name, '/', 1) = auth.uid()::text
  )
);

drop policy if exists "Skip auth dev can delete their own post media" on storage.objects;
create policy "Skip auth dev can delete their own post media"
on storage.objects
for delete
to anon, authenticated
using (
  public.is_skip_auth_enabled()
  and bucket_id = 'post-media'
  and (
    split_part(name, '/', 1) = public.resolve_skip_auth_profile_id()::text
    or split_part(name, '/', 1) = auth.uid()::text
  )
);

-- ------------------------------------------------------------
-- 3. POST HATES TABLE, TRIGGERS & POLICIES
-- ------------------------------------------------------------

create table if not exists public.post_hates (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  unique (post_id, user_id)
);

create index if not exists post_hates_user_idx
on public.post_hates (user_id, created_at desc);

create index if not exists post_hates_post_idx
on public.post_hates (post_id);

alter table public.posts add column if not exists hate_count integer not null default 0 check (hate_count >= 0);

create or replace function public.refresh_post_hate_count()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  target_post_id uuid := coalesce(new.post_id, old.post_id);
begin
  update public.posts
  set hate_count = (
    select count(*)::integer
    from public.post_hates
    where post_id = target_post_id
  )
  where id = target_post_id;

  return coalesce(new, old);
end;
$$;

drop trigger if exists on_post_hate_changed on public.post_hates;
create trigger on_post_hate_changed
after insert or delete on public.post_hates
for each row
execute function public.refresh_post_hate_count();

create or replace function public.toggle_post_hate(p_post_id uuid)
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
  from public.post_hates
  where post_id = p_post_id and user_id = viewer;

  if found then
    delete from public.post_hates
    where post_id = p_post_id and user_id = viewer;

    return jsonb_build_object(
      'hated', false,
      'hate_count', coalesce((select hate_count from public.posts where id = p_post_id), 0)
    );
  else
    insert into public.post_hates (post_id, user_id)
    values (p_post_id, viewer)
    on conflict (post_id, user_id) do nothing;

    return jsonb_build_object(
      'hated', true,
      'hate_count', coalesce((select hate_count from public.posts where id = p_post_id), 1)
    );
  end if;
end;
$$;

create or replace function public.has_hated_post(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.post_hates
    where post_id = p_post_id and user_id = public.app_viewer_id()
  );
$$;

grant select, insert, delete on public.post_hates to authenticated, anon;
grant execute on function public.toggle_post_hate(uuid) to authenticated, anon;
grant execute on function public.has_hated_post(uuid) to authenticated, anon;

alter table public.post_hates enable row level security;

drop policy if exists "Post hates are readable" on public.post_hates;
create policy "Post hates are readable"
on public.post_hates
for select
to authenticated, anon
using (true);

drop policy if exists "Users can hate posts" on public.post_hates;
create policy "Users can hate posts"
on public.post_hates
for insert
to authenticated, anon
with check (
  auth.uid() = user_id
  or (public.is_skip_auth_enabled() and user_id = public.resolve_skip_auth_profile_id())
);

drop policy if exists "Users can remove their hate" on public.post_hates;
create policy "Users can remove their hate"
on public.post_hates
for delete
to authenticated, anon
using (
  auth.uid() = user_id
  or (public.is_skip_auth_enabled() and user_id = public.resolve_skip_auth_profile_id())
);

