# Evergreen Estates — website + built-in CRM

A small real estate site with a lightweight lead CRM.

- **Stack:** Next.js 16 (App Router), Tailwind CSS v4, shadcn/ui, Supabase (`@supabase/ssr`).
- **Website:**
  - `/` — home with listings and an inquiry form.
  - `/properties/[slug]` — one listing with its own inquiry form.
  - `/contact` — general inquiry form.
- **CRM:**
  - `/admin/login` — email/password sign-in.
  - `/admin/crm` — summary cards, search, status filters, a pipeline board and a table view, plus a slide-over drawer to update status, set a follow-up date, edit notes or delete a lead.

Every inquiry form saves to the Supabase `leads` table through a Server Action (`app/actions/inquiry.ts`).

## Setup

### 1. Create the table

In the Supabase dashboard, open **SQL Editor → New query**. Paste in [`supabase/migrations/001_leads.sql`](supabase/migrations/001_leads.sql) and click **Run**.

The script creates the `leads` table and turns on Row Level Security:

- **Visitors** can only *insert* new leads. A new lead must have status `New Lead` and no follow-up date.
- **Signed-in users** can read, update and delete leads.

The script is safe to run more than once.

### 2. Lock sign-ups to admins only

Because any signed-in user can manage leads, make sure only you can sign in:

1. **Authentication → Sign In / Providers**: turn off **Allow new users to sign up**.
2. **Authentication → Users → Add user → Create new user**: enter your admin email and password, and tick **Auto Confirm User**.

Repeat step 2 for each extra agent who needs access.

### 3. Environment variables

```bash
cp .env.example .env.local
```

Fill in both values from **Project Settings → API**:

```
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon or publishable key>
```

You don't need a service-role key.

### 4. Run

```bash
npm install
npm run dev
```

Open http://localhost:3000. Agents sign in at http://localhost:3000/admin/login.

### 5. Deploy to Vercel

1. Import the repo into Vercel.
2. Set **Root Directory** to `real-estate`.
3. Add the two environment variables above.
4. Deploy.

## First-run checklist

- [ ] Submit the form on a property page. A green "Inquiry sent" toast appears.
- [ ] In Supabase **Table Editor → leads**, the row is there with status `New Lead`.
- [ ] Open `/admin/crm` while signed out. You're sent to `/admin/login`.
- [ ] Sign in. The lead appears in the **New Lead** column, and the summary cards count it.
- [ ] Open the lead and set the status to *Site Visit Scheduled*, add a follow-up date and a note, then **Save**. The card moves to the matching column.
- [ ] Delete a test lead from the drawer. It disappears.
- [ ] Sign out. `/admin/crm` sends you back to the login page.

## Where things live

| What | File |
| --- | --- |
| Inquiry Server Action (validation, honeypot, insert) | `app/actions/inquiry.ts` |
| Lead update/delete Server Actions | `app/actions/leads.ts` |
| Login / logout actions | `app/actions/auth.ts` |
| Route protection and session refresh | `proxy.ts`, `lib/supabase/proxy.ts` |
| Inquiry form, used on every page | `components/site/inquiry-form.tsx` |
| CRM dashboard, board, table and drawer | `components/crm/*` |
| Statuses, budget options, date formatting | `lib/leads.ts` |
| Sample listings | `lib/properties.ts` |
| Theme colours and fonts | `app/globals.css`, `app/layout.tsx` |

## Customising

- **Listings:** edit `lib/properties.ts`. The images are gradient placeholders (`components/site/property-image.tsx`). Swap in real photos with `next/image`.
- **Budget ranges:** edit `BUDGET_OPTIONS` in `lib/leads.ts`.
- **Date display:** dates show in `en-IN` / `Asia/Kolkata`. Change `APP_LOCALE` and `APP_TIME_ZONE` in `lib/leads.ts`.
- **Brand colours:** edit the CSS variables in `app/globals.css`. Dark mode follows the visitor's system setting.
- **Pipeline statuses:** the four statuses are listed in two places. Change both together: `LEAD_STATUSES` in `lib/leads.ts`, and the `check` constraint in the SQL migration.
