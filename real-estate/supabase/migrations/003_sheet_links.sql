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
