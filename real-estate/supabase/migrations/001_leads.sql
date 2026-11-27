-- Leads table for the built-in CRM.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.

create table if not exists public.leads (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  name              text not null,
  phone             text,
  email             text,
  budget            text,
  property_interest text,
  status            text not null default 'New Lead'
                    check (status in ('New Lead', 'Site Visit Scheduled', 'Negotiation', 'Closed')),
  notes             text,
  next_follow_up    date
);

create index if not exists leads_created_at_idx on public.leads (created_at desc);
create index if not exists leads_status_idx on public.leads (status);

-- Row Level Security
alter table public.leads enable row level security;

-- Website visitors (anon) can submit inquiries. Admins may also use the public form.
-- The WITH CHECK stops a visitor from setting pipeline fields themselves.
drop policy if exists "Anyone can submit an inquiry" on public.leads;
create policy "Anyone can submit an inquiry"
  on public.leads for insert
  to anon, authenticated
  with check (status = 'New Lead' and next_follow_up is null);

-- Only signed-in admins can read, update and delete.
-- Turn OFF public sign-ups (Authentication -> Sign In / Providers) so that
-- "authenticated" means only the admin accounts you create yourself.
drop policy if exists "Admins can read leads" on public.leads;
create policy "Admins can read leads"
  on public.leads for select
  to authenticated
  using (true);

drop policy if exists "Admins can update leads" on public.leads;
create policy "Admins can update leads"
  on public.leads for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Admins can delete leads" on public.leads;
create policy "Admins can delete leads"
  on public.leads for delete
  to authenticated
  using (true);

-- Table privileges (Supabase grants these by default; repeated here so the
-- script is self-contained). Anonymous visitors get INSERT only.
revoke all on public.leads from anon;
grant insert on public.leads to anon;
grant select, insert, update, delete on public.leads to authenticated;
