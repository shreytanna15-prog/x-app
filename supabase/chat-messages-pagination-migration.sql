-- Paginated thread messages: load the newest page first, older pages on demand.

create or replace function public.get_thread_messages_page(
  selected_thread_id uuid,
  page_limit integer default 30,
  before_created_at timestamptz default null
)
returns table (
  id uuid,
  thread_id uuid,
  sender_id uuid,
  body text,
  media_path text,
  media_bucket text,
  media_mime_type text,
  created_at timestamptz,
  delivered_at timestamptz,
  reply_to_message_id uuid,
  deleted_at timestamptz,
  deleted_by uuid
)
language sql
stable
security invoker
set search_path = public
as $$
  with filtered as (
    select
      m.id,
      m.thread_id,
      m.sender_id,
      m.body,
      m.media_path,
      m.media_bucket,
      m.media_mime_type,
      m.created_at,
      m.delivered_at,
      m.reply_to_message_id,
      m.deleted_at,
      m.deleted_by
    from public.chat_messages as m
    where m.thread_id = selected_thread_id
      and public.is_thread_member(m.thread_id, auth.uid())
      and not exists (
        select 1
        from public.chat_message_hides as h
        where h.message_id = m.id
          and h.user_id = auth.uid()
      )
      and (
        before_created_at is null
        or m.created_at < before_created_at
      )
    order by m.created_at desc
    limit greatest(page_limit, 1) + 1
  )
  select *
  from filtered
  order by created_at asc;
$$;

grant execute on function public.get_thread_messages_page(uuid, integer, timestamptz) to authenticated;
