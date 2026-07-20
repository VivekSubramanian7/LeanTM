# LeanTM

Lean task management for small agency teams (20–30 people). Multi-tenant SaaS:
each agency is an isolated organization enforced by Postgres Row Level Security.

## Features

- 3 roles: Founder, Admin, Team member — invite-only onboarding
- Teams, configurable task states, clients
- Tasks with title/description/assignee/due date/client
- Linear cross-team workflows with relative due-date offsets
  (e.g. "design review 2 days before the task deadline")
- Founder dashboard (org-wide) and Admin dashboard (own team only)
- Task list with filters + monthly calendar view

## Stack

Next.js 16 (App Router) · Supabase (Postgres, Auth, RLS) · Tailwind + shadcn/ui · Zod · date-fns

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
4. `npm install && npm run dev`
5. Visit http://localhost:3000/signup and create the founder account

## Environment variables

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=   # or NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# Development only — skip invite emails; copy accept link from Members UI
LEAN_TM_DEV_SKIP_INVITE_EMAIL=true
```

With `LEAN_TM_DEV_SKIP_INVITE_EMAIL=true` (and `npm run dev`), inviting a member
creates a pending invite and shows an `/accept-invite?token=…` link. Open that
link in Incognito, set name + password — no email required. The flag is ignored
outside development.

## Deployment (Vercel + Supabase Cloud)

1. Push this repo to GitHub and import it in Vercel
2. Set the env vars above in Vercel (`NEXT_PUBLIC_SITE_URL` = your production URL)
3. In Supabase → Authentication → URL Configuration set the Site URL to your
   production URL and add `https://<your-domain>/auth/callback` to Redirect URLs
4. **Email deliverability:** Supabase's built-in SMTP is rate-limited and for
   development only. For production invites configure custom SMTP
   (Supabase → Project Settings → Auth → SMTP) with Resend/Postmark/SES.

## Tests

- `npm test` — unit tests (date offsets, permissions, metrics)
- `npm run build` — type-checks and builds

## Auth notes (Next.js 16)

Session refresh runs in `src/proxy.ts` (Next.js Proxy, formerly middleware)
using `@supabase/ssr` with `getAll`/`setAll` cookie handlers.
