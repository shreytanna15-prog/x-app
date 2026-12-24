-- Allow any signed-in user to message any other user (no follow/contact requirement).

create or replace function public.can_message_user(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and target_user_id is not null
    and auth.uid() <> target_user_id;
$$;

create or replace function public.upsert_direct_thread(target_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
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
