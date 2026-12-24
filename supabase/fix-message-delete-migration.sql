-- Fix message delete: permanently remove rows instead of soft-delete with null body.
-- Run in Supabase SQL editor if delete shows:
--   chat_messages_body_or_media_check violation

alter table public.chat_messages
  drop constraint if exists chat_messages_body_or_media_check;

alter table public.chat_messages
  add constraint chat_messages_body_or_media_check
  check (
    deleted_at is not null
    or nullif(btrim(coalesce(body, '')), '') is not null
    or media_path is not null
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

grant execute on function public.delete_chat_message_for_everyone(uuid) to anon, authenticated;

grant delete on public.chat_messages to anon;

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
