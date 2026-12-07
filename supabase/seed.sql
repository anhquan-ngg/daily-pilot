-- Local development seed. Runs on `supabase db reset` only; never applied to hosted projects.
-- Add the Google account(s) you will sign in with locally.
insert into public.allowed_emails (email)
values ('nanhquan143@gmail.com')
on conflict do nothing;