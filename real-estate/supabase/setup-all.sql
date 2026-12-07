-- 5 Star Real Estate CRM: full database setup (migrations 001 + 002 + 003).
-- Paste all of this into Supabase → SQL Editor → New query, then click Run. Safe to run again.

-- ===================== 001_leads.sql =====================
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

-- ===================== 002_crm_roles.sql =====================
-- CRM upgrade: roles, lead ownership, call priority, change history,
-- activities (calls / notes / site visits / tasks), properties and daily reports.
-- Run AFTER 001_leads.sql, in the Supabase SQL Editor. Safe to run more than once.
--
-- Roles
--   master_admin : everything (assign leads, set call priority/date, delete, manage users, all reports)
--   admin        : sees and edits all leads/properties, cannot assign, delete or manage users
--   agent        : sees only leads assigned to them; can add leads (auto-assigned to themselves)

-------------------------------------------------------------------------------
-- Profiles (one per Supabase Auth user)
-------------------------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text,
  full_name  text,
  role       text not null default 'agent' check (role in ('master_admin', 'admin', 'agent')),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- Role of the signed-in user, or null for visitors / unknown / deactivated users.
create or replace function public.my_role()
returns text
language sql stable security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and active
$$;

-- New Auth users get a profile. The very first user becomes master admin;
-- others take the role the master admin chose (app_metadata, which users cannot edit).
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  wanted text := new.raw_app_meta_data ->> 'role';
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    case
      when not exists (select 1 from public.profiles where role = 'master_admin') then 'master_admin'
      when wanted in ('master_admin', 'admin', 'agent') then wanted
      else 'agent'
    end
  )
  on conflict (id) do nothing;
  return new;
end
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill users that already exist; the earliest becomes master admin if there is none.
insert into public.profiles (id, email, full_name, role)
select u.id, u.email,
       coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), split_part(u.email, '@', 1)),
       'agent'
from auth.users u
on conflict (id) do nothing;

update public.profiles
set role = 'master_admin'
where id = (select id from auth.users order by created_at limit 1)
  and not exists (select 1 from public.profiles where role = 'master_admin');

-- Never leave the CRM without an active master admin.
create or replace function public.profiles_guard()
returns trigger
language plpgsql
as $$
begin
  if new.id <> old.id then
    raise exception 'Profile id cannot change.';
  end if;
  if old.role = 'master_admin' and old.active
     and (new.role <> 'master_admin' or not new.active)
     and not exists (
       select 1 from public.profiles
       where role = 'master_admin' and active and id <> old.id
     ) then
    raise exception 'At least one active master admin is required.';
  end if;
  return new;
end
$$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

alter table public.profiles enable row level security;

drop policy if exists "Staff can see team members" on public.profiles;
create policy "Staff can see team members" on public.profiles
  for select to authenticated
  using ((select public.my_role()) is not null or id = auth.uid());

drop policy if exists "Master admin manages users" on public.profiles;
create policy "Master admin manages users" on public.profiles
  for update to authenticated
  using ((select public.my_role()) = 'master_admin')
  with check ((select public.my_role()) = 'master_admin');

-------------------------------------------------------------------------------
-- Leads: ownership, source, priority, pipeline stages
-------------------------------------------------------------------------------
alter table public.leads
  add column if not exists owner_id   uuid references public.profiles (id) on delete set null,
  add column if not exists created_by uuid references public.profiles (id) on delete set null,
  add column if not exists source     text not null default 'Website',
  add column if not exists priority   text,
  add column if not exists updated_at timestamptz not null default now();

alter table public.leads drop constraint if exists leads_priority_check;
alter table public.leads add constraint leads_priority_check
  check (priority in ('Hot', 'Warm', 'Cold'));

alter table public.leads drop constraint if exists leads_status_check;
alter table public.leads add constraint leads_status_check
  check (status in ('New Lead', 'Contacted', 'Site Visit Scheduled', 'Negotiation', 'Closed', 'Lost'));

create index if not exists leads_owner_idx on public.leads (owner_id);
create index if not exists leads_next_follow_up_idx on public.leads (next_follow_up);

-- Column-level rules the policies can't express.
-- next_follow_up is the call date set by the master admin ("call after a week").
create or replace function public.leads_guard()
returns trigger
language plpgsql
as $$
declare
  r text := public.my_role();
begin
  if tg_op = 'INSERT' then
    if r is null then
      -- Website visitor: pipeline fields are never theirs to set.
      new.owner_id := null;
      new.created_by := null;
      new.priority := null;
      new.next_follow_up := null;
      new.status := 'New Lead';
      new.source := 'Website';
    else
      new.created_by := auth.uid();
      if r = 'agent' then
        new.owner_id := auth.uid();          -- agents' own leads are theirs
      elsif r = 'admin' then
        new.owner_id := null;                -- only the master admin assigns
      end if;
      if r <> 'master_admin' then
        new.priority := null;
        new.next_follow_up := null;
      end if;
    end if;
    new.updated_at := now();
    return new;
  end if;

  -- UPDATE
  if r is distinct from 'master_admin' then
    if new.owner_id is distinct from old.owner_id then
      raise exception 'Only the master admin can assign leads.';
    end if;
    if new.priority is distinct from old.priority or new.next_follow_up is distinct from old.next_follow_up then
      raise exception 'Only the master admin can set call priority and call dates.';
    end if;
  end if;
  new.id := old.id;
  new.created_at := old.created_at;
  new.created_by := old.created_by;
  new.updated_at := now();
  return new;
end
$$;

drop trigger if exists leads_guard on public.leads;
create trigger leads_guard before insert or update on public.leads
  for each row execute function public.leads_guard();

-- Replace the v1 policies with role-aware ones.
drop policy if exists "Anyone can submit an inquiry" on public.leads;
drop policy if exists "Admins can read leads" on public.leads;
drop policy if exists "Admins can update leads" on public.leads;
drop policy if exists "Admins can delete leads" on public.leads;
drop policy if exists "Visitors can submit an inquiry" on public.leads;
drop policy if exists "Staff can add leads" on public.leads;
drop policy if exists "Staff see permitted leads" on public.leads;
drop policy if exists "Staff edit permitted leads" on public.leads;
drop policy if exists "Master admin deletes leads" on public.leads;

create policy "Visitors can submit an inquiry" on public.leads
  for insert to anon
  with check (status = 'New Lead' and owner_id is null and priority is null and next_follow_up is null);

create policy "Staff can add leads" on public.leads
  for insert to authenticated
  with check ((select public.my_role()) is not null);

create policy "Staff see permitted leads" on public.leads
  for select to authenticated
  using (
    (select public.my_role()) in ('master_admin', 'admin')
    or ((select public.my_role()) = 'agent' and owner_id = auth.uid())
  );

create policy "Staff edit permitted leads" on public.leads
  for update to authenticated
  using (
    (select public.my_role()) in ('master_admin', 'admin')
    or ((select public.my_role()) = 'agent' and owner_id = auth.uid())
  )
  with check (
    (select public.my_role()) in ('master_admin', 'admin')
    or ((select public.my_role()) = 'agent' and owner_id = auth.uid())
  );

create policy "Master admin deletes leads" on public.leads
  for delete to authenticated
  using ((select public.my_role()) = 'master_admin');

-------------------------------------------------------------------------------
-- Lead change history (written by trigger only)
-------------------------------------------------------------------------------
create table if not exists public.lead_history (
  id         bigint generated always as identity primary key,
  lead_id    uuid not null references public.leads (id) on delete cascade,
  changed_by uuid references public.profiles (id) on delete set null,
  changed_at timestamptz not null default now(),
  changes    jsonb not null   -- { "field": { "from": ..., "to": ... } }
);
create index if not exists lead_history_lead_idx on public.lead_history (lead_id, changed_at desc);

create or replace function public.leads_history()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  diff jsonb;
begin
  select jsonb_object_agg(o.key, jsonb_build_object('from', o.value, 'to', n.value))
  into diff
  from jsonb_each(to_jsonb(old)) o
  join jsonb_each(to_jsonb(new)) n using (key)
  where o.value is distinct from n.value
    and o.key not in ('updated_at');

  if diff is not null then
    insert into public.lead_history (lead_id, changed_by, changes)
    values (new.id, auth.uid(), diff);
  end if;
  return new;
end
$$;

drop trigger if exists leads_history on public.leads;
create trigger leads_history after update on public.leads
  for each row execute function public.leads_history();

alter table public.lead_history enable row level security;
drop policy if exists "History follows lead visibility" on public.lead_history;
create policy "History follows lead visibility" on public.lead_history
  for select to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_id));

-------------------------------------------------------------------------------
-- Activities: calls, notes, site visits, tasks
-------------------------------------------------------------------------------
create table if not exists public.activities (
  id         uuid primary key default gen_random_uuid(),
  lead_id    uuid not null references public.leads (id) on delete cascade,
  type       text not null check (type in ('call', 'note', 'site_visit', 'task')),
  body       text,
  outcome    text,
  due_at     timestamptz,
  done       boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists activities_lead_idx on public.activities (lead_id, created_at desc);
create index if not exists activities_due_idx on public.activities (due_at) where not done;

alter table public.activities enable row level security;

drop policy if exists "Activities follow lead visibility" on public.activities;
create policy "Activities follow lead visibility" on public.activities
  for select to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_id));

drop policy if exists "Staff log activities on their leads" on public.activities;
create policy "Staff log activities on their leads" on public.activities
  for insert to authenticated
  with check (
    (select public.my_role()) is not null
    and created_by = auth.uid()
    and exists (select 1 from public.leads l where l.id = lead_id)
  );

drop policy if exists "Authors and managers update activities" on public.activities;
create policy "Authors and managers update activities" on public.activities
  for update to authenticated
  using (
    exists (select 1 from public.leads l where l.id = lead_id)
    and (created_by = auth.uid() or (select public.my_role()) in ('master_admin', 'admin'))
  )
  with check (exists (select 1 from public.leads l where l.id = lead_id));

drop policy if exists "Master admin deletes activities" on public.activities;
create policy "Master admin deletes activities" on public.activities
  for delete to authenticated
  using ((select public.my_role()) = 'master_admin');

-------------------------------------------------------------------------------
-- Properties (inventory; published ones appear on the website)
-------------------------------------------------------------------------------
create table if not exists public.properties (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  title       text not null,
  location    text,
  price       text,
  beds        int,
  baths       int,
  area        text,
  type        text,
  summary     text,
  description text,
  features    text[] not null default '{}',
  status      text not null default 'Available' check (status in ('Available', 'Under Offer', 'Sold')),
  published   boolean not null default true,
  tone        text not null default 'from-stone-900 via-stone-600 to-stone-300',
  created_by  uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.properties enable row level security;

drop policy if exists "Anyone can see published properties" on public.properties;
create policy "Anyone can see published properties" on public.properties
  for select to anon, authenticated
  using (published or (select public.my_role()) is not null);

drop policy if exists "Staff add properties" on public.properties;
create policy "Staff add properties" on public.properties
  for insert to authenticated
  with check ((select public.my_role()) is not null and created_by = auth.uid());

drop policy if exists "Managers and authors edit properties" on public.properties;
create policy "Managers and authors edit properties" on public.properties
  for update to authenticated
  using ((select public.my_role()) in ('master_admin', 'admin') or ((select public.my_role()) = 'agent' and created_by = auth.uid()))
  with check ((select public.my_role()) is not null);

drop policy if exists "Master admin deletes properties" on public.properties;
create policy "Master admin deletes properties" on public.properties
  for delete to authenticated
  using ((select public.my_role()) = 'master_admin');

insert into public.properties (slug, title, location, price, beds, baths, area, type, summary, description, features, tone, created_by) values
  ('cedar-ridge-residence', 'Cedar Ridge Residence', 'Hillcrest Heights', '₹1.85 Cr', 4, 3, '3,200 sq ft', 'Detached house',
   'Timber-and-glass family home on a quiet ridge with valley views.',
   'A light-filled four-bedroom home set on a half-acre lot. Open living spaces flow onto a wraparound deck, the kitchen has a walk-in pantry, and the primary suite opens to a private terrace overlooking the valley.',
   array['Wraparound deck','Double garage','Home office','Solar panels'], 'from-emerald-900 via-emerald-700 to-stone-400', null),
  ('harbour-view-penthouse', 'Harbour View Penthouse', 'Marina District', '₹2.4 Cr', 3, 2, '2,150 sq ft', 'Penthouse',
   'Top-floor apartment with a 270° terrace over the harbour.',
   'Occupying the entire top floor, this penthouse pairs floor-to-ceiling glass with a generous terrace. Includes two parking bays, concierge, and access to the building''s pool and gym.',
   array['Private terrace','Concierge','2 parking bays','Pool & gym'], 'from-sky-900 via-sky-700 to-stone-300', null),
  ('old-mill-townhouse', 'Old Mill Townhouse', 'Riverside Quarter', '₹98 L', 3, 2, '1,780 sq ft', 'Townhouse',
   'Restored brick townhouse steps from the river walk.',
   'A carefully restored end-of-terrace townhouse with exposed brick, oak floors and a sunny courtyard garden. Walk to cafés, the market and the river path.',
   array['Courtyard garden','Original brickwork','Loft storage','Walk to transit'], 'from-amber-900 via-orange-700 to-stone-300', null),
  ('meadow-lane-cottage', 'Meadow Lane Cottage', 'Willow Creek', '₹64 L', 2, 1, '1,100 sq ft', 'Cottage',
   'Updated two-bed cottage with a large garden and studio.',
   'A charming cottage with a new kitchen and bathroom, wood-burning stove and a detached garden studio — ideal as a starter home or weekend retreat.',
   array['Garden studio','Wood stove','New kitchen','Large garden'], 'from-lime-900 via-green-700 to-stone-300', null),
  ('the-atrium-loft', 'The Atrium Loft', 'Arts District', '₹1.12 Cr', 2, 2, '1,650 sq ft', 'Loft apartment',
   'Double-height warehouse loft with a mezzanine bedroom.',
   'Converted from a 1920s print works, this loft features 18-foot ceilings, steel-framed windows and a mezzanine primary suite. Secure parking and a shared roof garden.',
   array['18 ft ceilings','Mezzanine','Roof garden','Secure parking'], 'from-stone-900 via-stone-600 to-stone-300', null),
  ('lakeside-estate', 'Lakeside Estate', 'Silver Lake', '₹4.75 Cr', 6, 5, '6,400 sq ft', 'Estate',
   'Waterfront estate with private dock and guest house.',
   'Set on two acres of landscaped grounds with 200 feet of lake frontage. The main house is complemented by a guest cottage, boathouse with private dock, and a heated pool.',
   array['Private dock','Guest house','Heated pool','2 acres'], 'from-teal-900 via-cyan-700 to-stone-300', null)
on conflict (slug) do nothing;

-------------------------------------------------------------------------------
-- Daily reports (each person their own; master admin sees all)
-------------------------------------------------------------------------------
create table if not exists public.daily_reports (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  report_date  date not null default current_date,
  calls_made   int not null default 0 check (calls_made >= 0),
  site_visits  int not null default 0 check (site_visits >= 0),
  deals_closed int not null default 0 check (deals_closed >= 0),
  summary      text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, report_date)
);

alter table public.daily_reports enable row level security;

drop policy if exists "See own reports; master sees all" on public.daily_reports;
create policy "See own reports; master sees all" on public.daily_reports
  for select to authenticated
  using (user_id = auth.uid() or (select public.my_role()) = 'master_admin');

drop policy if exists "Staff write own reports" on public.daily_reports;
create policy "Staff write own reports" on public.daily_reports
  for insert to authenticated
  with check (user_id = auth.uid() and (select public.my_role()) is not null);

drop policy if exists "Staff edit own reports" on public.daily_reports;
create policy "Staff edit own reports" on public.daily_reports
  for update to authenticated
  using (user_id = auth.uid() or (select public.my_role()) = 'master_admin')
  with check (user_id = auth.uid() or (select public.my_role()) = 'master_admin');

drop policy if exists "Master admin deletes reports" on public.daily_reports;
create policy "Master admin deletes reports" on public.daily_reports
  for delete to authenticated
  using ((select public.my_role()) = 'master_admin');

-------------------------------------------------------------------------------
-- Table privileges: visitors may only submit inquiries and read published listings.
-------------------------------------------------------------------------------
revoke all on public.profiles, public.lead_history, public.activities, public.daily_reports from anon;
revoke all on public.properties from anon;
grant select on public.properties to anon;
grant select, update on public.profiles to authenticated;
grant select on public.lead_history to authenticated;
grant select, insert, update, delete on public.activities, public.properties, public.daily_reports to authenticated;

-- ===================== 003_sheet_links.sql =====================
-- ============================================================================
-- 5 Star Real Estate CRM: live links for Google Sheets and Excel
-- Run after 002_crm_roles.sql. Safe to run more than once.
--
-- A live link is a secret URL that returns leads or daily reports as CSV.
-- Google Sheets reads it with =IMPORTDATA("<link>"); Excel with Data → From Web.
-- Only the master admin can create, see or revoke links, and a link stops
-- working as soon as its creator is no longer an active master admin.
-- ============================================================================

create table if not exists public.sheet_links (
  id           uuid primary key default gen_random_uuid(),
  -- 64 hex characters from two random UUIDs (~244 random bits)
  token        text not null unique
               default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  dataset      text not null check (dataset in ('leads', 'reports')),
  label        text,
  created_by   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);

alter table public.sheet_links enable row level security;

drop policy if exists "Master admin manages sheet links" on public.sheet_links;
create policy "Master admin manages sheet links" on public.sheet_links
  for all to authenticated
  using ((select public.my_role()) = 'master_admin')
  with check ((select public.my_role()) = 'master_admin' and created_by = (select auth.uid()));

revoke all on public.sheet_links from anon;
grant select, insert, update, delete on public.sheet_links to authenticated;

-- Returns {"dataset": ..., "rows": [...]} for a live link, or null when the link
-- is unknown, revoked, or its creator lost master admin access.
create or replace function public.sheet_link_rows(p_token text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  link public.sheet_links;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    return null;
  end if;

  select * into link from public.sheet_links where token = p_token;
  if not found then
    return null;
  end if;

  if not exists (
    select 1 from public.profiles
    where id = link.created_by and role = 'master_admin' and active
  ) then
    return null;
  end if;

  update public.sheet_links set last_used_at = now() where id = link.id;

  if link.dataset = 'leads' then
    return json_build_object('dataset', 'leads', 'rows', (
      select coalesce(json_agg(x order by x.created_at desc), '[]'::json)
      from (
        select l.name, l.phone, l.email, l.budget, l.property_interest, l.source,
               l.status, l.priority, l.next_follow_up,
               coalesce(o.full_name, o.email) as owner,
               l.created_at, l.updated_at, l.notes
        from public.leads l
        left join public.profiles o on o.id = l.owner_id
      ) x
    ));
  end if;

  return json_build_object('dataset', 'reports', 'rows', (
    select coalesce(json_agg(x order by x.report_date desc, x.person), '[]'::json)
    from (
      select r.report_date, coalesce(p.full_name, p.email) as person,
             r.calls_made, r.site_visits, r.deals_closed, r.summary
      from public.daily_reports r
      left join public.profiles p on p.id = r.user_id
    ) x
  ));
end
$$;

revoke all on function public.sheet_link_rows(text) from public;
grant execute on function public.sheet_link_rows(text) to anon, authenticated;
