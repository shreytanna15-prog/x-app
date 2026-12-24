-- Erudite auth v1: Supabase Auth with email + password and Google.
--
-- What this does:
--   1. Phone number becomes optional.
--   2. Adds onboarding + terms columns to profiles.
--   3. New-user trigger that works for email and Google sign-ups.
--   4. Restores the profiles -> auth.users link so deleting a user cascades.
--
-- Safe to run more than once. Run in the Supabase SQL editor.

-- 1) Phone number is optional. Multiple NULLs are allowed by the unique constraint.
alter table public.profiles
  alter column phone_number drop not null;

-- Empty strings from the old sign-up flow become NULL.
update public.profiles
set phone_number = null
where phone_number is not null and trim(phone_number) = '';

-- 2) Onboarding + terms acceptance.
alter table public.profiles
  add column if not exists onboarded_at timestamptz,
  add column if not exists terms_accepted_at timestamptz;

-- Existing users skip onboarding.
update public.profiles
set onboarded_at = created_at
where onboarded_at is null;

-- 3) New-user trigger: works for email sign-up and Google sign-in.
--    - Picks a display name from full_name / name / email.
--    - Generates a unique username (adds a number if the name is taken).
--    - Never fails on a missing or empty phone number.
--    - Leaves onboarded_at NULL so the app shows the onboarding screen.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_username text;
  candidate_username text;
  suffix integer := 0;
  display_name text;
  phone text;
begin
  base_username := lower(
    regexp_replace(
      coalesce(
        nullif(new.raw_user_meta_data ->> 'username', ''),
        split_part(coalesce(new.email, ''), '@', 1),
        ''
      ),
      '[^a-zA-Z0-9_]+',
      '',
      'g'
    )
  );

  if base_username = '' then
    base_username := 'user_' || replace(left(new.id::text, 8), '-', '');
  end if;

  candidate_username := base_username;

  while exists (
    select 1
    from public.profiles
    where username = candidate_username
      and id <> new.id
  ) loop
    suffix := suffix + 1;
    candidate_username := base_username || suffix::text;
  end loop;

  display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'New user'
  );

  phone := nullif(
    trim(coalesce(new.raw_user_meta_data ->> 'phone_number', new.phone, '')),
    ''
  );

  insert into public.profiles (id, full_name, username, phone_number, bio)
  values (
    new.id,
    display_name,
    candidate_username,
    phone,
    nullif(new.raw_user_meta_data ->> 'bio', '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

-- 4) Restore profiles.id -> auth.users(id) with ON DELETE CASCADE.
--    The old Clerk migration dropped it. NOT VALID skips checking existing
--    orphan rows (dev / skip-auth profiles) but enforces it for new rows.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_id_fkey'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_id_fkey foreign key (id)
      references auth.users (id) on delete cascade not valid;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Production safety check (read-only). Run this on the PRODUCTION project.
-- Any rows returned are dev-only "skip auth" policies that loosen security.
-- Drop each one with: drop policy "<policyname>" on <schemaname>.<tablename>;
--
--   select schemaname, tablename, policyname
--   from pg_policies
--   where policyname ilike 'Skip auth dev%';
-- ---------------------------------------------------------------------------
