# LeanTM

Lean task management for small agency teams (20–30 people). Multi-tenant SaaS:
each agency is an isolated organization enforced by Postgres Row Level Security.

## Features

- 3 roles: Founder, Admin, Team member — invite-only onboarding
- Teams, configurable task states, clients
- Tasks with title/description/assignee/due date/client
- Linear cross-team workflows with relative due-date offsets
  (e.g. "design review 2 days before the task deadline")
- Sequential workflow handoff + review “request changes”
- Founder dashboard (org-wide) and Admin dashboard (own team only)
- Task list with filters + monthly calendar view
- Import content-calendar PDFs (CLIENT CONTENT CALENDAR template) into tasks
- Setting: daily capacity per person + Available capacity on the dashboard

## Stack

Next.js 16 (App Router) · Supabase (Postgres, Auth, RLS) · Tailwind + shadcn/ui · Zod · date-fns

**Hosting:** Vercel for the Next.js app + Supabase Cloud for database/auth. This matches
current Vercel/Next.js and [Supabase Vercel Marketplace](https://supabase.com/docs/guides/integrations/vercel-marketplace) guidance.

## Local development

1. Create a Supabase project at https://supabase.com
2. `cp .env.local.example .env.local` and fill in the values
   (Project Settings → API for the URL and keys). Prefer the
   **publishable** key; the legacy anon key also works.
3. Apply migrations:
   ```bash
   npx supabase link --project-ref <PROJECT_REF>
   npx supabase db push
   ```
   (Applies `00001_schema`, `00002_rls`, `00003_workflow_gate`.)
4. `npm install && npm run dev`
5. Visit http://localhost:3000/signup and create the founder account

## Environment variables

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=   # or NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=             # or SUPABASE_SECRET_KEY (Marketplace)
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# Development only — skip invite emails; copy accept link from Members UI
LEAN_TM_DEV_SKIP_INVITE_EMAIL=true
```

With `LEAN_TM_DEV_SKIP_INVITE_EMAIL=true` (and `npm run dev`), inviting a member
creates a pending invite and shows an `/accept-invite?token=…` link. Open that
link in Incognito, set name + password — no email required. The flag is ignored
outside development — **do not set it on Vercel Production**.

## Deployment (Vercel + Supabase Cloud)

### A. Prepare Supabase

1. Ensure your Supabase project exists and migrations are applied:
   ```bash
   npx supabase link --project-ref <PROJECT_REF>
   npx supabase db push
   ```
   Or paste each file in `supabase/migrations/` into the SQL Editor (in order).
2. Copy keys from **Project Settings → API**:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - Publishable (or anon) key → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - Service role (or secret) key → `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_SECRET_KEY`
3. **Production invites:** Supabase built-in SMTP is rate-limited. Configure custom SMTP
   under **Project Settings → Auth → SMTP** (Resend, Postmark, or SES).
4. You will set **Authentication → URL Configuration** after you have the Vercel URL
   (step C below).

### B. Deploy the Next.js app on Vercel

1. Push this repository to GitHub.
2. Open [vercel.com/new](https://vercel.com/new) → **Import** the repo.
3. Framework Preset should be **Next.js** (auto-detected). Leave build settings default
   (`next build`).
4. Under **Environment Variables**, add for **Production** (and Preview if you want):

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://xxxx.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable or anon key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role key (or use `SUPABASE_SECRET_KEY`) |
   | `NEXT_PUBLIC_SITE_URL` | temporary: your eventual URL, or update after first deploy |

   Do **not** add `LEAN_TM_DEV_SKIP_INVITE_EMAIL` for Production.

5. Click **Deploy**. Note the URL (e.g. `https://leantm.vercel.app`).
6. Set `NEXT_PUBLIC_SITE_URL` to that exact URL (or your custom domain) and
   **Redeploy**. `NEXT_PUBLIC_*` values are inlined at build time
   ([Next.js env docs](https://nextjs.org/docs/app/guides/environment-variables)).

### C. Connect Supabase Auth to Vercel

In Supabase → **Authentication → URL Configuration**:

1. **Site URL** = `https://<your-vercel-or-custom-domain>`
2. **Redirect URLs** include:
   - `https://<your-domain>/auth/callback`
3. Save.

Invite emails use `NEXT_PUBLIC_SITE_URL` + `/auth/callback` so the invitee lands on
`/accept-invite?token=…` after Auth.

### D. Smoke test

1. Open `https://<your-domain>/signup` → create a founder org.
2. Create a task / workflow; confirm `/tasks` and `/dashboard` load.
3. **Settings → Members** → invite an admin (real inbox + SMTP, or check Auth → Users).
4. Accept invite in another browser → confirm role-scoped sidebar.

### E. Optional: Vercel Marketplace Supabase

You can install [Supabase for Vercel](https://vercel.com/marketplace/supabase) to sync
`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` automatically.
Marketplace also syncs `SUPABASE_SECRET_KEY`, which LeanTM accepts as a fallback for
the service role.

Still required manually:

- Run LeanTM SQL migrations (`supabase/migrations/` is not applied by Marketplace).
- Set `NEXT_PUBLIC_SITE_URL`.
- Configure Auth Site URL / Redirect URLs and production SMTP.

## Tests

- `npm test` — unit tests (date offsets, permissions, metrics, workflow gates)
- `npm run build` — type-checks and builds

## Auth notes (Next.js 16)

Session refresh runs in `src/proxy.ts` (Next.js Proxy, formerly middleware)
using `@supabase/ssr` with `getAll`/`setAll` cookie handlers.
