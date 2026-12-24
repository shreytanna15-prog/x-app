-- ============================================================
-- POST REPOSTS
-- ============================================================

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

-- Toggle repost: if already reposted, remove; otherwise, insert
create or replace function public.toggle_post_repost(p_post_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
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

-- Repost with comment: always inserts (repost + comment)
create or replace function public.repost_with_comment(p_post_id uuid, p_comment text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
  new_repost_id uuid;
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  -- Upsert the repost record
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

-- Check if user has reposted a post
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
    where post_id = p_post_id and user_id = auth.uid()
  );
$$;

-- Grants
grant select, insert, delete on public.post_reposts to authenticated;
grant execute on function public.toggle_post_repost(uuid) to authenticated;
grant execute on function public.repost_with_comment(uuid, text) to authenticated;
grant execute on function public.has_reposted(uuid) to authenticated;

-- RLS
alter table public.post_reposts enable row level security;

drop policy if exists "Post reposts are readable to signed-in users" on public.post_reposts;
create policy "Post reposts are readable to signed-in users"
on public.post_reposts
for select
to authenticated
using (true);

drop policy if exists "Users can repost from their own account" on public.post_reposts;
create policy "Users can repost from their own account"
on public.post_reposts
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can remove their own reposts" on public.post_reposts;
create policy "Users can remove their own reposts"
on public.post_reposts
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can update their own reposts" on public.post_reposts;
create policy "Users can update their own reposts"
on public.post_reposts
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Realtime
do $$
begin
  begin
    alter publication supabase_realtime add table public.post_reposts;
  exception
    when duplicate_object then null;
  end;
end;
$$;
