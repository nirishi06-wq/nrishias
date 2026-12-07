# 5 Star Real Estate: website and CRM

A real estate website with a built-in CRM for a small sales team. The CRM's layout follows Zoho CRM.

- **Stack:** Next.js 16 (App Router), Tailwind CSS v4, shadcn/ui, Supabase (`@supabase/ssr`).
- **Website:**
  - `/` lists properties and has an inquiry form.
  - `/properties/[slug]` shows one property with its own inquiry form.
  - `/contact` has a general inquiry form.
  - Website properties come from the CRM's **Properties** page.
- **CRM:** everything lives under `/admin`. Sign in at `/admin/login`.

| Page | What it does |
| --- | --- |
| **Dashboard** `/admin` | Shows key numbers, calls due (hot leads first), upcoming calls, site visits and tasks. The master admin also sees unassigned leads and a team table. |
| **Leads** `/admin/leads` | Pipeline board and table views, with search and filters for status, owner, priority and calls due. |
| **Lead page** `/admin/leads/[id]` | Log calls with an outcome, add notes, schedule site visits and tasks. The timeline shows every action and every field change. Logging a call or a site visit moves the status forward automatically. |
| **Properties** `/admin/properties` | Add and edit listings, set availability, and choose whether each one shows on the website. Changes go live straight away. |
| **Reports** `/admin/reports` | Each person files a daily report, with call and site-visit counts pre-filled from the CRM. The master admin also gets a full team report. |
| **Excel & Sheets** `/admin/sheets` | Download leads and daily reports as Excel or CSV, import leads from a spreadsheet or Google Sheets link, and (master admin) create live links that keep a sheet in sync. |
| **Team & access** `/admin/users` | Master admin only. Change roles, switch people off, and create logins. |

## Roles

The database enforces every rule below with Row Level Security and triggers, not just the UI.

| | Master admin | Admin | Agent |
| --- | :-: | :-: | :-: |
| See leads | All | All | Own only |
| Add leads, contacts and properties | ✓ | ✓ | ✓ (their leads are assigned to them) |
| Edit contact details | ✓ | ✓ | Own leads |
| Log calls, notes, site visits and tasks | ✓ | ✓ | ✓ |
| Set call priority (Hot/Warm/Cold) and the next call date | ✓ | – | – |
| Assign or reassign leads | ✓ | – | – |
| Undo any change in a lead's history | ✓ | – | – |
| Delete anything | ✓ | – | – |
| Daily reports | Own report plus the full team report | Own | Own |
| Download to Excel/CSV | Everything | All leads, own reports | Own leads, own reports |
| Import leads from Excel/CSV/Google Sheets | ✓ (can set priority, next call and owner) | ✓ (unassigned) | ✓ (assigned to them) |
| Live links for Google Sheets / Excel | ✓ | – | – |
| Manage users | ✓ | – | – |

More detail:
- **Edits are recorded.** Every edit to a lead is saved to `lead_history` with who made it and the old and new values. The master admin can undo any change from the timeline.
- **Visitor inquiries.** Website inquiries come in unassigned, and the master admin assigns them. Visitors can only insert leads. Any status, owner or priority they try to send is discarded.
- **Agent properties.** Agents can edit only the properties they added.
- **Switched-off users.** A user who is switched off (or has no profile) sees a "No access" page.

## Setup

### 1. Run the SQL

In Supabase, go to **SQL Editor → New query**. Run these in order:
1. [`supabase/migrations/001_leads.sql`](supabase/migrations/001_leads.sql)
2. [`supabase/migrations/002_crm_roles.sql`](supabase/migrations/002_crm_roles.sql)
3. [`supabase/migrations/003_sheet_links.sql`](supabase/migrations/003_sheet_links.sql)

All three scripts are safe to run again. To run them in one go, paste [`supabase/setup-all.sql`](supabase/setup-all.sql) instead: it contains all three, in order.

Migration `002` does the following:
- Adds the roles, the lead history, activities, properties (seeded with the six sample listings) and daily reports.
- Gives every existing user a profile. **The earliest user becomes the master admin.**
- Gives new users the **Agent** role by default. A user created with `app_metadata.role` of `admin` or `master_admin` gets that role instead.

### 2. Keep sign-ups closed

1. Open **Authentication → Sign In / Providers**.
2. Turn off **Allow new users to sign up**.

There are two ways to add people afterwards:
- **From the CRM:** the master admin adds them on **Team & access**. This needs `SUPABASE_SERVICE_ROLE_KEY`; see step 3.
- **From Supabase:** go to **Authentication → Users → Add user** and tick **Auto Confirm User**. The person appears as an Agent, and the master admin can change their role.

### 3. Environment variables

```bash
cp .env.example .env.local
```

Fill these in from **Project Settings → API**:

```
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon or publishable key>
SUPABASE_SERVICE_ROLE_KEY=<optional; server only>
```

`SUPABASE_SERVICE_ROLE_KEY` is only used to create logins from Team & access. It is read on the server only.

### 4. Run

```bash
npm install
npm run dev
```

### 5. Deploy to Vercel

Set **Root Directory** to `real-estate` and add the environment variables. Then redeploy, because the `NEXT_PUBLIC_` values are built into the app.

## Excel and Google Sheets

Open **Excel & Sheets** in the CRM sidebar (or **Import / export** on the Leads page).

**Download.** Leads and daily reports download as `.xlsx` (header row frozen, filters on) or `.csv`. Each person gets only what they're allowed to see. Values that look like formulas (for example `=HYPERLINK(...)` typed into the website form) are stored as plain text, so opening a file never runs anything.

**Import.**
- Upload an `.xlsx` or `.csv` file, or paste a Google Sheets link. Google Sheets must be shared as **Anyone with the link → Viewer**.
- Columns are matched by name, so `Mobile No`, `Customer Name` and `Remarks` all work. Download the **Template** to see every supported column.
- You see a preview before anything is saved. Rows without a name, or without a phone or valid email, are skipped. Leads whose phone (last 10 digits) or email is already in the CRM are flagged, and skipped by default.
- Dates can be `2026-12-15`, `15/12/2026` or real Excel dates. Import up to 2,000 rows (5 MB) at a time.
- The usual role rules apply. Agents own what they import. Priority, next call and owner are applied only for the master admin.

**Live links (master admin).** A live link is a secret URL that returns the current leads or daily reports as CSV:
- **Google Sheets:** paste `=IMPORTDATA("<link>")` into cell A1. Google refreshes it about once an hour.
- **Excel:** **Data → Get Data → From Web**, paste the link and click **Load**. Use **Refresh All**, or set auto-refresh in **Query Properties**.

Anyone with the link can read that data, so revoke links you no longer need. A link also stops working if the master admin who created it is switched off or loses the role. Live links are read-only: edit leads in the CRM.

## Where things live

| What | File |
| --- | --- |
| Database, roles and security | `supabase/migrations/*.sql` |
| Role rules (UI side) and shared types | `lib/crm.ts` |
| Session and role checks | `lib/auth.ts` |
| Server Actions | `app/actions/{leads,properties,reports,users,inquiry,auth,sheets}.ts` |
| Excel/CSV reading and writing | `lib/spreadsheet.ts` |
| Downloads and live links | `app/api/export/[dataset]/route.ts`, `app/api/sheets/[token]/route.ts` |
| CRM pages | `app/admin/(crm)/**` |
| CRM components | `components/crm/*` |
| Statuses, priorities, sources, call outcomes, date formatting | `lib/leads.ts` |
| Website listings (Supabase, cached) | `lib/properties.ts` |
| Route protection | `proxy.ts`, `lib/supabase/proxy.ts` |

## Customising

- **Pipeline statuses:** edit `LEAD_STATUSES` in `lib/leads.ts` and the `leads_status_check` constraint in `002_crm_roles.sql` together.
- **Sources, call outcomes and budget ranges:** edit `LEAD_SOURCES`, `CALL_OUTCOMES` and `BUDGET_OPTIONS` in `lib/leads.ts`.
- **Dates:** dates show in `en-IN` format and the `Asia/Kolkata` time zone. To change them, edit `APP_LOCALE` and `APP_TIME_ZONE` in `lib/leads.ts`.
