-- Seed demo post data using whatever profiles already exist.
-- Run this in the Supabase SQL Editor after schema.sql.
-- If you only have one profile, all demo posts will belong to that account.

begin;

delete from public.post_likes
where post_id = any (
  array[
    '00000000-0000-0000-0000-000000000101'::uuid,
    '00000000-0000-0000-0000-000000000102'::uuid,
    '00000000-0000-0000-0000-000000000103'::uuid,
    '00000000-0000-0000-0000-000000000104'::uuid,
    '00000000-0000-0000-0000-000000000105'::uuid,
    '00000000-0000-0000-0000-000000000106'::uuid
  ]
);

delete from public.post_comments
where id = any (
  array[
    '00000000-0000-0000-0000-000000000201'::uuid,
    '00000000-0000-0000-0000-000000000202'::uuid,
    '00000000-0000-0000-0000-000000000203'::uuid,
    '00000000-0000-0000-0000-000000000204'::uuid
  ]
);

delete from public.posts
where id = any (
  array[
    '00000000-0000-0000-0000-000000000101'::uuid,
    '00000000-0000-0000-0000-000000000102'::uuid,
    '00000000-0000-0000-0000-000000000103'::uuid,
    '00000000-0000-0000-0000-000000000104'::uuid,
    '00000000-0000-0000-0000-000000000105'::uuid,
    '00000000-0000-0000-0000-000000000106'::uuid
  ]
);

do $$
declare
  profile_ids uuid[];
  profile_count integer;
begin
  select coalesce(array_agg(id order by created_at, id), '{}'), count(*)
  into profile_ids, profile_count
  from public.profiles;

  if profile_count = 0 then
    raise exception 'No profiles found. Create at least one signed-in user before running seed-posts.sql';
  end if;

  insert into public.posts (
    id,
    user_id,
    content,
    reply_to_post_id,
    share_count,
    created_at,
    updated_at
  )
  values
    (
      '00000000-0000-0000-0000-000000000101',
      profile_ids[((1 - 1) % profile_count) + 1],
      'A polished social product is 70% rhythm. The right spacing and motion make the whole thing feel trustworthy before anyone reads a word.',
      null,
      19,
      timezone('utc', now()) - interval '2 minutes',
      timezone('utc', now()) - interval '2 minutes'
    ),
    (
      '00000000-0000-0000-0000-000000000102',
      profile_ids[((2 - 1) % profile_count) + 1],
      'Late-night build update: the new composer feels lighter, calmer, and faster. Tiny details, huge difference.',
      null,
      11,
      timezone('utc', now()) - interval '14 minutes',
      timezone('utc', now()) - interval '14 minutes'
    ),
    (
      '00000000-0000-0000-0000-000000000103',
      profile_ids[((3 - 1) % profile_count) + 1],
      'If your dark mode needs pure black everywhere, add one elevated layer that catches light. That contrast is where the premium feel lives.',
      null,
      41,
      timezone('utc', now()) - interval '33 minutes',
      timezone('utc', now()) - interval '33 minutes'
    ),
    (
      '00000000-0000-0000-0000-000000000104',
      profile_ids[((4 - 1) % profile_count) + 1],
      'Shipped a prototype for threaded replies today. No backend yet, still feels real when the interface respects hierarchy and pacing.',
      null,
      5,
      timezone('utc', now()) - interval '1 hour',
      timezone('utc', now()) - interval '1 hour'
    ),
    (
      '00000000-0000-0000-0000-000000000105',
      profile_ids[((5 - 1) % profile_count) + 1],
      'Replying to the rhythm point: a great feed is less about adding cards and more about removing visual hesitation.',
      '00000000-0000-0000-0000-000000000101',
      4,
      timezone('utc', now()) - interval '2 hours',
      timezone('utc', now()) - interval '2 hours'
    ),
    (
      '00000000-0000-0000-0000-000000000106',
      profile_ids[((6 - 1) % profile_count) + 1],
      'Small UX note: message access feels clearer when the interface explains why a thread is open, not just whether it is.',
      null,
      9,
      timezone('utc', now()) - interval '4 hours',
      timezone('utc', now()) - interval '4 hours'
    );

  insert into public.post_comments (
    id,
    post_id,
    user_id,
    parent_comment_id,
    body,
    created_at,
    updated_at
  )
  values
    (
      '00000000-0000-0000-0000-000000000201',
      '00000000-0000-0000-0000-000000000101',
      profile_ids[((2 - 1) % profile_count) + 1],
      null,
      'That first sentence is the whole playbook.',
      timezone('utc', now()) - interval '90 seconds',
      timezone('utc', now()) - interval '90 seconds'
    ),
    (
      '00000000-0000-0000-0000-000000000202',
      '00000000-0000-0000-0000-000000000101',
      profile_ids[((3 - 1) % profile_count) + 1],
      '00000000-0000-0000-0000-000000000201',
      'Exactly. Rhythm is interface memory.',
      timezone('utc', now()) - interval '60 seconds',
      timezone('utc', now()) - interval '60 seconds'
    ),
    (
      '00000000-0000-0000-0000-000000000203',
      '00000000-0000-0000-0000-000000000102',
      profile_ids[((4 - 1) % profile_count) + 1],
      null,
      'The new composer looks expensive in the best way.',
      timezone('utc', now()) - interval '10 minutes',
      timezone('utc', now()) - interval '10 minutes'
    ),
    (
      '00000000-0000-0000-0000-000000000204',
      '00000000-0000-0000-0000-000000000103',
      profile_ids[((5 - 1) % profile_count) + 1],
      null,
      'One elevated plane changes everything.',
      timezone('utc', now()) - interval '20 minutes',
      timezone('utc', now()) - interval '20 minutes'
    );

  insert into public.post_likes (post_id, user_id)
  values
    ('00000000-0000-0000-0000-000000000101', profile_ids[((1 - 1) % profile_count) + 1]),
    ('00000000-0000-0000-0000-000000000101', profile_ids[((2 - 1) % profile_count) + 1]),
    ('00000000-0000-0000-0000-000000000101', profile_ids[((3 - 1) % profile_count) + 1]),
    ('00000000-0000-0000-0000-000000000102', profile_ids[((1 - 1) % profile_count) + 1]),
    ('00000000-0000-0000-0000-000000000102', profile_ids[((4 - 1) % profile_count) + 1]),
    ('00000000-0000-0000-0000-000000000103', profile_ids[((2 - 1) % profile_count) + 1]),
    ('00000000-0000-0000-0000-000000000103', profile_ids[((3 - 1) % profile_count) + 1]),
    ('00000000-0000-0000-0000-000000000103', profile_ids[((5 - 1) % profile_count) + 1]),
    ('00000000-0000-0000-0000-000000000104', profile_ids[((1 - 1) % profile_count) + 1]),
    ('00000000-0000-0000-0000-000000000105', profile_ids[((2 - 1) % profile_count) + 1]),
    ('00000000-0000-0000-0000-000000000106', profile_ids[((3 - 1) % profile_count) + 1]),
    ('00000000-0000-0000-0000-000000000106', profile_ids[((4 - 1) % profile_count) + 1])
  on conflict do nothing;

  raise notice 'Seeded demo posts with % existing profile(s).', profile_count;
end;
$$;

commit;
