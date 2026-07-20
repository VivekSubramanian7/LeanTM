# LeanTM — Lean Task Management for Small Agency Teams — Design Spec

**Date:** 2026-07-20
**Status:** Approved

## Context

Small agencies (20–30 people) run chaotic operations on Google Sheets. LeanTM is a lean, production-ready, multi-tenant SaaS task management system built for them: three roles (Founder / Admin / Member), teams, configurable task states, cross-team workflows with relative due dates, client tagging, performance dashboards, and list + calendar views. The goal is a hostable product that can be offered to many agencies.

Decisions confirmed during brainstorming:
- **Onboarding:** invite-only (Founder → Admins → Members)
- **Auth:** Supabase Auth (email/password + magic-link invites)
- **Framework:** Next.js 15 App Router + Server Actions
- **Workflows:** linear chains with relative due-date offsets
- **Dashboard metrics:** task completion metrics (no time tracking)
- **Tenancy:** multi-tenant, one database, RLS isolation
- **Clients:** tagged directly on tasks (no project entity)
- **Architecture:** Next.js + Supabase direct with RLS as the security backbone

## 1. Tech Stack

| Concern | Choice |
|---|---|
| Framework | Next.js 15 (App Router, Server Components, Server Actions), TypeScript |
| Database/Auth | Supabase (Postgres, Auth, RLS, Realtime) |
| UI | Tailwind CSS + shadcn/ui |
| Validation | Zod (forms + Server Actions) |
| Dates | date-fns |
| Deployment | Vercel + Supabase Cloud |

## 2. Data Model (Postgres, all tables have `org_id` except organizations)

- **organizations**: `id, name, slug, created_at`
- **profiles** (extends `auth.users`): `id, org_id, role ('founder'|'admin'|'member'), full_name, email, admin_id (nullable FK→profiles — which admin a member reports to), is_active, created_at`
- **teams**: `id, org_id, name, created_at`
- **team_members**: `team_id, profile_id` (junction)
- **task_states**: `id, org_id, name, position, color, is_terminal (marks "done" states for metrics)`
- **clients**: `id, org_id, name, contact_email, created_at`
- **workflows**: `id, org_id, name, created_by, created_at`
- **workflow_steps**: `id, workflow_id, position, title, assignee_team_id, due_date_offset_days (int, negative = before anchor due date), created_at`
- **tasks**: `id, org_id, title, description, created_by, assignee_id, client_id (nullable), state_id, due_date, workflow_id (nullable), parent_task_id (nullable — links workflow step tasks to anchor task), workflow_step_position (nullable), created_at, updated_at`
- **invitations**: `id, org_id, email, role, invited_by, admin_id (nullable), token, expires_at, accepted_at`

**Workflow semantics:** applying a workflow to a task auto-generates one linked child task per step; each child's `due_date = anchor.due_date + offset_days`. Parent task shows step progress.

**Seed states per new org:** Open, In Progress, Blocked, Done (Done marked terminal).

## 3. Roles & Permissions

| Action | Founder | Admin | Member |
|---|---|---|---|
| Create/edit tasks | ✅ any assignee | ✅ own members only | ❌ |
| Change task state | ✅ | ✅ | ✅ own tasks only |
| Dashboard | full org | own members | ❌ |
| Manage task states | ✅ | ✅ | ❌ |
| Manage teams | ✅ | ❌ | ❌ |
| Invite admins | ✅ | ❌ | ❌ |
| Invite members | ✅ | ✅ (under self) | ❌ |
| Manage clients / workflows | ✅ | ✅ | ❌ |

Enforced twice: RLS policies at the database (org isolation + role scoping) and Zod-validated Server Actions at the app layer.

## 4. Onboarding Flow

1. Founder signs up → creates organization → seeded default task states.
2. Founder invites Admins by email (invitation row + Supabase invite email with token link).
3. Invitee lands on `/accept-invite?token=…`, sets password, profile auto-created with correct `org_id`, `role`, `admin_id`.
4. Admins invite Members the same way (scoped under themselves).
5. Deactivation (`is_active=false`) instead of deletion to preserve history.

## 5. Pages & Features

- **`(auth)`**: login, signup (founder org creation), accept-invite
- **Tasks list** (`/tasks`): filter by assignee/state/client/team/due date; role-scoped visibility
- **Calendar** (`/calendar`): month/week view, tasks plotted on due dates, role-scoped
- **Task detail**: slide-over; members can change state only; admins/founders edit all fields; shows workflow step progress on anchor tasks
- **Task create**: title, description, assignee (scoped), client, due date, optional workflow (generates step tasks)
- **Workflows** (`/workflows`): builder — named workflow with ordered steps, each step: title, responsible team, offset days
- **Dashboard** (`/dashboard`): KPIs (total, completed this week/month, overdue, on-time rate), per-member breakdown table, overdue list. Founder = org-wide; Admin = own members
- **Settings**: task states CRUD (reorder), teams, members (invite/deactivate), clients, org profile

## 6. Project Structure

```
src/
  app/(auth)/…          login, signup, accept-invite
  app/(app)/…           dashboard, tasks, calendar, workflows, settings/{states,teams,members,clients,org}
  components/{ui,tasks,dashboard,layout}/
  lib/supabase/{client,server,admin,middleware}.ts
  lib/actions/          Server Actions (tasks, invites, workflows, states, clients, teams)
  lib/types/            generated Supabase types
  lib/utils/            date offset calc, permission helpers
  hooks/
supabase/migrations/    SQL migrations (schema + RLS policies)
supabase/seed.sql
```

## 7. Security Architecture

- Every tenant table carries `org_id`; RLS policy: `org_id = (select org_id from profiles where id = auth.uid())`.
- Role scoping in RLS: members read tasks assigned to them; admins read tasks of profiles where `admin_id = auth.uid()` (plus their own); founders read all org rows.
- Service-role client used **only** server-side for invitation creation.
- Server Actions re-validate role permissions before every mutation.

## 8. Verification Plan

- `npm run build` passes; TypeScript strict.
- Supabase local (CLI) migrations apply cleanly; RLS tested with per-role JWTs (member cannot read other members' tasks; admin cannot read outside their members; org A cannot read org B).
- E2E happy path via browser: founder signup → invite admin → invite member → create states → create workflow → create task with workflow (verify child task due date offsets) → member changes state → dashboard reflects metrics → calendar shows tasks.
