-- ============================================================
-- VOICE CALLS (1-to-1)
-- Run this in Supabase Dashboard → SQL Editor
-- ============================================================

create table if not exists public.voice_calls (
  id uuid primary key default gen_random_uuid(),
  caller_id uuid not null references public.profiles (id) on delete cascade,
  callee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'ringing' check (status in ('ringing', 'active', 'declined', 'missed', 'ended')),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint voice_calls_different_users_check check (caller_id <> callee_id)
);

create index if not exists voice_calls_callee_status_idx
on public.voice_calls (callee_id, status, created_at desc);

create index if not exists voice_calls_caller_idx
on public.voice_calls (caller_id);

drop trigger if exists set_voice_calls_updated_at on public.voice_calls;
create trigger set_voice_calls_updated_at
before update on public.voice_calls
for each row
execute function public.set_updated_at();

-- Initiate a voice call
create or replace function public.initiate_voice_call(p_callee_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  call_id uuid;
  can_contact boolean;
begin
  if caller is null then
    raise exception 'Authentication required';
  end if;

  if caller = p_callee_id then
    raise exception 'You cannot call yourself';
  end if;

  can_contact := public.can_message_user(p_callee_id);
  if not can_contact then
    raise exception 'You cannot call this user. You must follow each other or be contacts.';
  end if;

  insert into public.voice_calls (caller_id, callee_id, status)
  values (caller, p_callee_id, 'ringing')
  returning id into call_id;

  return call_id;
end;
$$;

-- Answer or decline a call
create or replace function public.respond_to_voice_call(
  p_call_id uuid,
  p_accept boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
  call_callee uuid;
  call_status text;
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  select callee_id, status into call_callee, call_status
  from public.voice_calls
  where id = p_call_id;

  if call_callee is null then
    raise exception 'Call not found';
  end if;

  if call_callee <> viewer then
    raise exception 'You are not the recipient of this call';
  end if;

  if call_status <> 'ringing' then
    raise exception 'Call cannot be answered - invalid status';
  end if;

  if p_accept then
    update public.voice_calls
    set status = 'active', started_at = timezone('utc', now())
    where id = p_call_id;
  else
    update public.voice_calls
    set status = 'declined', ended_at = timezone('utc', now())
    where id = p_call_id;
  end if;
end;
$$;

-- End an active call
create or replace function public.end_voice_call(p_call_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
  call_caller uuid;
  call_callee uuid;
begin
  if viewer is null then
    raise exception 'Authentication required';
  end if;

  select caller_id, callee_id into call_caller, call_callee
  from public.voice_calls
  where id = p_call_id;

  if call_caller is null then
    raise exception 'Call not found';
  end if;

  if viewer <> call_caller and viewer <> call_callee then
    raise exception 'You are not part of this call';
  end if;

  update public.voice_calls
  set status = 'ended', ended_at = timezone('utc', now())
  where id = p_call_id;
end;
$$;

-- Mark a ringing call as missed
create or replace function public.mark_call_missed(p_call_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.voice_calls
  set status = 'missed', ended_at = timezone('utc', now())
  where id = p_call_id and status = 'ringing';
end;
$$;

-- Permissions
grant select, insert on public.voice_calls to authenticated;
grant update on public.voice_calls to authenticated;
grant execute on function public.initiate_voice_call(uuid) to authenticated;
grant execute on function public.respond_to_voice_call(uuid, boolean) to authenticated;
grant execute on function public.end_voice_call(uuid) to authenticated;
grant execute on function public.mark_call_missed(uuid) to authenticated;

-- RLS
alter table public.voice_calls enable row level security;

drop policy if exists "Users can read their own calls" on public.voice_calls;
create policy "Users can read their own calls"
on public.voice_calls
for select
to authenticated
using (caller_id = auth.uid() or callee_id = auth.uid());

drop policy if exists "Users can initiate calls" on public.voice_calls;
create policy "Users can initiate calls"
on public.voice_calls
for insert
to authenticated
with check (caller_id = auth.uid());

drop policy if exists "Participants can update calls" on public.voice_calls;
create policy "Participants can update calls"
on public.voice_calls
for update
to authenticated
using (caller_id = auth.uid() or callee_id = auth.uid())
with check (caller_id = auth.uid() or callee_id = auth.uid());

-- Realtime
do $$
begin
  begin
    alter publication supabase_realtime add table public.voice_calls;
  exception
    when duplicate_object then null;
  end;
end;
$$;
