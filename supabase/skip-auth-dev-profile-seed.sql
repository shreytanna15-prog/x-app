-- Dev skip-auth profile seed.
-- The skip-auth bootstrap picks the FIRST profile from public.profiles by
-- created_at, so at least one profile row must exist. This script creates a
-- Supabase auth user (whose on_auth_user_created trigger inserts the matching
-- profile), which satisfies the profiles.id -> auth.users.id foreign key.
--
-- Run in the Supabase SQL editor for your current project, then reload the app.
-- Edit the phone number / name / username below.

insert into auth.users (id, phone, phone_confirmed_at, raw_user_meta_data)
values (
  '00000000-0000-0000-0000-00000000a001',
  '+919876543210',
  now(),
  jsonb_build_object(
    'full_name', 'Parth',
    'username', 'parth',
    'phone_number', '+919876543210',
    'bio', 'Building Pulse'
  )
)
on conflict (id) do nothing;