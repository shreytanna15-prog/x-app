-- Clerk auth bridge: link Clerk users to existing profile rows.

alter table public.profiles
  drop constraint if exists profiles_id_fkey;

alter table public.profiles
  add column if not exists clerk_user_id text;

create unique index if not exists profiles_clerk_user_id_key
  on public.profiles (clerk_user_id)
  where clerk_user_id is not null;

create or replace function public.upsert_clerk_profile(
  p_clerk_user_id text,
  p_full_name text,
  p_username text,
  p_phone_number text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  resolved_id uuid;
  normalized_username text;
begin
  if coalesce(trim(p_clerk_user_id), '') = '' then
    raise exception 'Clerk user id is required';
  end if;

  if coalesce(trim(p_phone_number), '') = '' then
    raise exception 'Phone number is required';
  end if;

  normalized_username := lower(regexp_replace(coalesce(nullif(trim(p_username), ''), 'user'), '[^a-z0-9_]+', '', 'g'));

  if normalized_username = '' then
    normalized_username := 'user';
  end if;

  select id
  into resolved_id
  from public.profiles
  where clerk_user_id = p_clerk_user_id
  limit 1;

  if resolved_id is null then
    select id
    into resolved_id
    from public.profiles
    where phone_number = p_phone_number
    limit 1;
  end if;

  if resolved_id is null then
    resolved_id := gen_random_uuid();

    insert into public.profiles (
      id,
      clerk_user_id,
      full_name,
      username,
      phone_number
    )
    values (
      resolved_id,
      p_clerk_user_id,
      coalesce(nullif(trim(p_full_name), ''), 'New user'),
      normalized_username,
      p_phone_number
    );
  else
    update public.profiles
    set
      clerk_user_id = p_clerk_user_id,
      full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
      username = case
        when username is null or username = '' then normalized_username
        else username
      end,
      phone_number = p_phone_number,
      updated_at = timezone('utc', now())
    where id = resolved_id;
  end if;

  return resolved_id;
end;
$$;

grant execute on function public.upsert_clerk_profile(text, text, text, text) to authenticated;
grant execute on function public.upsert_clerk_profile(text, text, text, text) to anon;
