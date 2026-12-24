-- ============================================================
-- POST HATES MIGRATION
-- Stores when a user marks a post as "hate post".
-- Works with both authenticated and skip-auth (anon) users.
-- ============================================================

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

-- Optional hate_count column on posts
alter table public.posts add column if not exists hate_count integer not null default 0 check (hate_count >= 0);

-- Trigger to keep hate_count in sync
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

-- Toggle post hate RPC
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

-- Function to check if user has hated a post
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

-- Table Grants
grant select, insert, delete on public.post_hates to authenticated, anon;
grant execute on function public.toggle_post_hate(uuid) to authenticated, anon;
grant execute on function public.has_hated_post(uuid) to authenticated, anon;

-- RLS Policies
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
