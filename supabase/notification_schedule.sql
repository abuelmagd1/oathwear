-- Run once in Supabase → SQL Editor.
-- Adds per-device "receive hours" to push_subscriptions.

alter table public.push_subscriptions
  add column if not exists schedule_enabled boolean not null default false,
  add column if not exists receive_from     time    not null default '09:00',
  add column if not exists receive_until    time    not null default '23:00',
  add column if not exists tz               text    not null default 'Africa/Cairo';

-- Lets admins save the hours from the Notifications page.
drop policy if exists "admins update push subscriptions" on public.push_subscriptions;
create policy "admins update push subscriptions"
  on public.push_subscriptions
  for update
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));
