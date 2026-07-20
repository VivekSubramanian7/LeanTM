# LeanTM Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build LeanTM — a multi-tenant task management SaaS for small agencies with Founder/Admin/Member roles, teams, configurable task states, linear workflows with relative due dates, clients, dashboards, and list + calendar views.

**Architecture:** Next.js 15 App Router talking directly to Supabase (Postgres + Auth + RLS). Server Actions (Zod-validated) perform all mutations; RLS policies enforce org isolation and role scoping at the database. Service-role client is used server-side only for signup/invitations.

**Tech Stack:** Next.js 15 (TypeScript, App Router), Supabase (`@supabase/supabase-js`, `@supabase/ssr`), Tailwind CSS + shadcn/ui, Zod, date-fns, Vitest.

**Spec:** `docs/superpowers/specs/2026-07-20-leantm-design.md`

## Global Constraints

- TypeScript strict mode; `npm run build` must pass at the end of every task.
- All tenant tables carry `org_id`; every RLS policy scopes by `private.current_org_id()`.
- Roles are exactly: `'founder' | 'admin' | 'member'`.
- Server Actions validate input with Zod AND re-check role permissions before mutating — never trust RLS alone for field-level rules.
- Service-role key (`SUPABASE_SERVICE_ROLE_KEY`) is imported only in `src/lib/supabase/admin.ts` guarded by `server-only`.
- Dates for `due_date` are `date` columns handled as `yyyy-MM-dd` strings.
- Default seeded states per org: Open, In Progress, Blocked, Done (Done has `is_terminal = true`).
- Commit after every task with a conventional-commit message.
- Env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`.

---

### Task 1: Scaffold Next.js project

**Files:**
- Create: entire Next.js app at repo root (`src/`, `package.json`, etc.)
- Create: `vitest.config.ts`, `.env.local.example`

**Interfaces:**
- Produces: a building Next.js 15 TS app with Tailwind, shadcn/ui, and test runner. Path alias `@/*` → `src/*`.

- [ ] **Step 1: Scaffold into a temp dir and move to root** (repo root is non-empty — it has `docs/` and `.git/`)

Run (Git Bash):
```bash
cd /d/LeanTM
npx create-next-app@latest web --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --yes
cd web && mv * .[!.]* .. 2>/dev/null; cd .. && rmdir web
```
Expected: `package.json`, `src/app/` now at `D:\LeanTM` root. (If `mv` complains about `.` entries, ignore — only real files must move.)

- [ ] **Step 2: Install dependencies**

```bash
npm i @supabase/supabase-js @supabase/ssr zod date-fns server-only
npm i -D vitest
```

- [ ] **Step 3: Init shadcn/ui and add components**

```bash
npx shadcn@latest init -d
npx shadcn@latest add button card dialog input label select table badge sheet textarea
```
Expected: `src/components/ui/*.tsx` created.

- [ ] **Step 4: Add vitest config and test script**

Create `vitest.config.ts`:
```ts
import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: { include: ["src/**/*.test.ts"] },
});
```
In `package.json` scripts add: `"test": "vitest run"`.

- [ ] **Step 5: Add env example file**

Create `.env.local.example`:
```
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR-ANON-KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR-SERVICE-ROLE-KEY
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

- [ ] **Step 6: Verify build**

Run: `npm run build` — Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add -A && git commit -m "chore: scaffold Next.js 15 app with Tailwind, shadcn/ui, vitest"
```

---

### Task 2: Database schema migration

**Files:**
- Create: `supabase/migrations/00001_schema.sql`
- Create: `supabase/config.toml` (via `supabase init`)

**Interfaces:**
- Produces: all tables (`organizations, profiles, teams, team_members, task_states, clients, workflows, workflow_steps, tasks, invitations`), seed-states trigger, `completed_at` trigger. Later tasks rely on these exact column names.

- [ ] **Step 1: Init Supabase CLI project**

```bash
npx supabase init
```
Expected: `supabase/config.toml` created.

- [ ] **Step 2: Write the schema migration**

Create `supabase/migrations/00001_schema.sql`:
```sql
create extension if not exists "pgcrypto";

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  role text not null check (role in ('founder','admin','member')),
  full_name text not null,
  email text not null,
  admin_id uuid references public.profiles(id),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table public.team_members (
  team_id uuid not null references public.teams(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  primary key (team_id, profile_id)
);

create table public.task_states (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  position int not null default 0,
  color text not null default '#6b7280',
  is_terminal boolean not null default false
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  contact_email text,
  created_at timestamptz not null default now()
);

create table public.workflows (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.workflow_steps (
  id uuid primary key default gen_random_uuid(),
  workflow_id uuid not null references public.workflows(id) on delete cascade,
  position int not null,
  title text not null,
  assignee_team_id uuid references public.teams(id) on delete set null,
  due_date_offset_days int not null default 0,
  created_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  title text not null,
  description text,
  created_by uuid references public.profiles(id),
  assignee_id uuid references public.profiles(id),
  client_id uuid references public.clients(id) on delete set null,
  state_id uuid not null references public.task_states(id),
  due_date date not null,
  workflow_id uuid references public.workflows(id) on delete set null,
  parent_task_id uuid references public.tasks(id) on delete cascade,
  workflow_step_position int,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  email text not null,
  role text not null check (role in ('admin','member')),
  invited_by uuid references public.profiles(id),
  admin_id uuid references public.profiles(id),
  token uuid not null unique default gen_random_uuid(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index tasks_org_due_idx on public.tasks (org_id, due_date);
create index tasks_assignee_idx on public.tasks (assignee_id);
create index profiles_org_idx on public.profiles (org_id);

-- Seed default task states for each new organization
create or replace function public.seed_default_states()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.task_states (org_id, name, position, color, is_terminal) values
    (new.id, 'Open', 0, '#6b7280', false),
    (new.id, 'In Progress', 1, '#3b82f6', false),
    (new.id, 'Blocked', 2, '#ef4444', false),
    (new.id, 'Done', 3, '#22c55e', true);
  return new;
end $$;

create trigger organizations_seed_states
after insert on public.organizations
for each row execute function public.seed_default_states();

-- Maintain completed_at and updated_at on tasks
create or replace function public.on_task_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.state_id is distinct from old.state_id then
    if exists (select 1 from public.task_states s where s.id = new.state_id and s.is_terminal) then
      new.completed_at := now();
    else
      new.completed_at := null;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger tasks_on_update
before update on public.tasks
for each row execute function public.on_task_update();
```

- [ ] **Step 3: Human/setup action — link Supabase project and push**

Requires a Supabase project (user creates at supabase.com if not already done) and `.env.local` filled from `.env.local.example`.
```bash
npx supabase link --project-ref <PROJECT_REF>
npx supabase db push
```
Expected: migration applies with no errors. (Alternative: paste the SQL into the Supabase Dashboard SQL editor and run it.)

- [ ] **Step 4: Commit**

```bash
git add supabase && git commit -m "feat: database schema with seed-states and completed_at triggers"
```

---

### Task 3: RLS policies migration

**Files:**
- Create: `supabase/migrations/00002_rls.sql`

**Interfaces:**
- Consumes: tables from Task 2.
- Produces: `private.current_org_id()` and `private.current_user_role()` helper functions; RLS enabled on all tables with the role scoping later tasks depend on.

- [ ] **Step 1: Write the RLS migration**

Create `supabase/migrations/00002_rls.sql`:
```sql
create schema if not exists private;

create or replace function private.current_org_id()
returns uuid language sql stable security definer set search_path = public as $$
  select org_id from public.profiles where id = auth.uid()
$$;

create or replace function private.current_user_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

grant usage on schema private to authenticated;
grant execute on function private.current_org_id() to authenticated;
grant execute on function private.current_user_role() to authenticated;

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.task_states enable row level security;
alter table public.clients enable row level security;
alter table public.workflows enable row level security;
alter table public.workflow_steps enable row level security;
alter table public.tasks enable row level security;
alter table public.invitations enable row level security;

-- organizations
create policy org_select on public.organizations for select to authenticated
  using (id = private.current_org_id());
create policy org_update on public.organizations for update to authenticated
  using (id = private.current_org_id() and private.current_user_role() = 'founder');

-- profiles (org-visible; managed by self/founder/own admin)
create policy profiles_select on public.profiles for select to authenticated
  using (org_id = private.current_org_id());
create policy profiles_update on public.profiles for update to authenticated
  using (
    org_id = private.current_org_id() and (
      id = auth.uid()
      or private.current_user_role() = 'founder'
      or (private.current_user_role() = 'admin' and admin_id = auth.uid())
    )
  );

-- teams (founder manages)
create policy teams_select on public.teams for select to authenticated
  using (org_id = private.current_org_id());
create policy teams_insert on public.teams for insert to authenticated
  with check (org_id = private.current_org_id() and private.current_user_role() = 'founder');
create policy teams_update on public.teams for update to authenticated
  using (org_id = private.current_org_id() and private.current_user_role() = 'founder');
create policy teams_delete on public.teams for delete to authenticated
  using (org_id = private.current_org_id() and private.current_user_role() = 'founder');

-- team_members
create policy team_members_select on public.team_members for select to authenticated
  using (team_id in (select id from public.teams where org_id = private.current_org_id()));
create policy team_members_insert on public.team_members for insert to authenticated
  with check (
    private.current_user_role() = 'founder'
    and team_id in (select id from public.teams where org_id = private.current_org_id())
  );
create policy team_members_delete on public.team_members for delete to authenticated
  using (
    private.current_user_role() = 'founder'
    and team_id in (select id from public.teams where org_id = private.current_org_id())
  );

-- task_states (founder/admin manage)
create policy states_select on public.task_states for select to authenticated
  using (org_id = private.current_org_id());
create policy states_write on public.task_states for all to authenticated
  using (org_id = private.current_org_id() and private.current_user_role() in ('founder','admin'))
  with check (org_id = private.current_org_id() and private.current_user_role() in ('founder','admin'));

-- clients (founder/admin manage)
create policy clients_select on public.clients for select to authenticated
  using (org_id = private.current_org_id());
create policy clients_write on public.clients for all to authenticated
  using (org_id = private.current_org_id() and private.current_user_role() in ('founder','admin'))
  with check (org_id = private.current_org_id() and private.current_user_role() in ('founder','admin'));

-- workflows (founder/admin manage)
create policy workflows_select on public.workflows for select to authenticated
  using (org_id = private.current_org_id());
create policy workflows_write on public.workflows for all to authenticated
  using (org_id = private.current_org_id() and private.current_user_role() in ('founder','admin'))
  with check (org_id = private.current_org_id() and private.current_user_role() in ('founder','admin'));

-- workflow_steps (via parent workflow)
create policy wf_steps_select on public.workflow_steps for select to authenticated
  using (workflow_id in (select id from public.workflows where org_id = private.current_org_id()));
create policy wf_steps_write on public.workflow_steps for all to authenticated
  using (
    private.current_user_role() in ('founder','admin')
    and workflow_id in (select id from public.workflows where org_id = private.current_org_id())
  )
  with check (
    private.current_user_role() in ('founder','admin')
    and workflow_id in (select id from public.workflows where org_id = private.current_org_id())
  );

-- tasks: founder sees all; admin sees own + their members'; member sees assigned
create policy tasks_select on public.tasks for select to authenticated
  using (
    org_id = private.current_org_id() and (
      private.current_user_role() = 'founder'
      or (private.current_user_role() = 'admin' and (
        created_by = auth.uid() or assignee_id = auth.uid() or assignee_id is null
        or assignee_id in (select id from public.profiles where admin_id = auth.uid())
      ))
      or assignee_id = auth.uid()
    )
  );
create policy tasks_insert on public.tasks for insert to authenticated
  with check (org_id = private.current_org_id() and private.current_user_role() in ('founder','admin'));
create policy tasks_update on public.tasks for update to authenticated
  using (
    org_id = private.current_org_id() and (
      private.current_user_role() = 'founder'
      or (private.current_user_role() = 'admin' and (
        created_by = auth.uid() or assignee_id = auth.uid() or assignee_id is null
        or assignee_id in (select id from public.profiles where admin_id = auth.uid())
      ))
      or assignee_id = auth.uid()
    )
  );
create policy tasks_delete on public.tasks for delete to authenticated
  using (org_id = private.current_org_id() and private.current_user_role() in ('founder','admin'));

-- invitations (visible to founder/admin; written via service role only)
create policy invitations_select on public.invitations for select to authenticated
  using (org_id = private.current_org_id() and private.current_user_role() in ('founder','admin'));
```
Note: member "state change only" is a **field-level** rule that RLS cannot express — it is enforced in the `changeTaskState` Server Action (Task 13). Admin-scope on unassigned tasks (`assignee_id is null`) is intentionally visible so admins can pick up generated workflow step tasks.

- [ ] **Step 2: Push and verify**

```bash
npx supabase db push
```
Expected: applies cleanly.

- [ ] **Step 3: Commit**

```bash
git add supabase && git commit -m "feat: RLS policies for org isolation and role scoping"
```

---

### Task 4: Supabase clients, types, and auth middleware

**Files:**
- Create: `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/admin.ts`
- Create: `src/middleware.ts`
- Create: `src/lib/types/database.ts`
- Create: `src/lib/auth.ts`

**Interfaces:**
- Produces:
  - `createClient(): SupabaseClient` (browser, from `client.ts`)
  - `createClient(): Promise<SupabaseClient>` (server, from `server.ts`)
  - `createAdminClient(): SupabaseClient` (service role, from `admin.ts`)
  - `getCurrentProfile(): Promise<Profile>` and `requireRole(profile, roles)` from `lib/auth.ts`
  - Types: `Role`, `Profile`, `Organization`, `Team`, `TaskState`, `Client`, `Workflow`, `WorkflowStep`, `Task`, `Invitation` from `lib/types/database.ts`

- [ ] **Step 1: Write the shared types**

Create `src/lib/types/database.ts`:
```ts
export type Role = "founder" | "admin" | "member";

export interface Organization {
  id: string;
  name: string;
  slug: string;
  created_at: string;
}

export interface Profile {
  id: string;
  org_id: string;
  role: Role;
  full_name: string;
  email: string;
  admin_id: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Team {
  id: string;
  org_id: string;
  name: string;
  created_at: string;
}

export interface TaskState {
  id: string;
  org_id: string;
  name: string;
  position: number;
  color: string;
  is_terminal: boolean;
}

export interface Client {
  id: string;
  org_id: string;
  name: string;
  contact_email: string | null;
  created_at: string;
}

export interface Workflow {
  id: string;
  org_id: string;
  name: string;
  created_by: string | null;
  created_at: string;
}

export interface WorkflowStep {
  id: string;
  workflow_id: string;
  position: number;
  title: string;
  assignee_team_id: string | null;
  due_date_offset_days: number;
  created_at: string;
}

export interface Task {
  id: string;
  org_id: string;
  title: string;
  description: string | null;
  created_by: string | null;
  assignee_id: string | null;
  client_id: string | null;
  state_id: string;
  due_date: string; // yyyy-MM-dd
  workflow_id: string | null;
  parent_task_id: string | null;
  workflow_step_position: number | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Invitation {
  id: string;
  org_id: string;
  email: string;
  role: "admin" | "member";
  invited_by: string | null;
  admin_id: string | null;
  token: string;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}
```

- [ ] **Step 2: Write the three Supabase clients**

Create `src/lib/supabase/client.ts`:
```ts
import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
```

Create `src/lib/supabase/server.ts`:
```ts
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // called from a Server Component — middleware refreshes sessions
          }
        },
      },
    }
  );
}
```

Create `src/lib/supabase/admin.ts`:
```ts
import "server-only";
import { createClient } from "@supabase/supabase-js";

export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}
```

- [ ] **Step 3: Write the middleware**

Create `src/middleware.ts`:
```ts
import { type NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isAuthPage = path === "/login" || path === "/signup";
  const isPublic =
    isAuthPage || path.startsWith("/auth") || path.startsWith("/accept-invite");

  if (!user && !isPublic) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (user && isAuthPage) {
    return NextResponse.redirect(new URL("/tasks", request.url));
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
```

- [ ] **Step 4: Write the auth helpers**

Create `src/lib/auth.ts`:
```ts
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Role } from "@/lib/types/database";

export async function getCurrentProfile(): Promise<Profile> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!profile || !profile.is_active) redirect("/login");
  return profile as Profile;
}

export function requireRole(profile: Profile, roles: Role[]): void {
  if (!roles.includes(profile.role)) redirect("/tasks");
}
```

- [ ] **Step 5: Verify build and commit**

Run: `npm run build` — Expected: PASS.
```bash
git add src && git commit -m "feat: supabase clients, middleware, shared types, auth helpers"
```

---

### Task 5: Utility functions (TDD)

**Files:**
- Create: `src/lib/utils/dates.ts`, `src/lib/utils/dates.test.ts`
- Create: `src/lib/utils/permissions.ts`, `src/lib/utils/permissions.test.ts`
- Create: `src/lib/utils/metrics.ts`, `src/lib/utils/metrics.test.ts`

**Interfaces:**
- Produces:
  - `calcStepDueDate(anchorDueDate: string, offsetDays: number): string`
  - `canManageTasks(role: Role): boolean`
  - `canAssignTo(actor: { id: string; role: Role }, target: { id: string; admin_id: string | null }): boolean`
  - `computeKpis(tasks: MetricTask[], now: Date): Kpis`
  - `computeMemberMetrics(tasks: MetricTask[], now: Date): MemberMetrics[]`
  - `MetricTask` = `{ assignee_id: string | null; due_date: string; completed_at: string | null; is_terminal: boolean }`

- [ ] **Step 1: Write failing tests for date calc**

Create `src/lib/utils/dates.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { calcStepDueDate } from "./dates";

describe("calcStepDueDate", () => {
  it("subtracts days for negative offsets (2 days before)", () => {
    expect(calcStepDueDate("2026-08-10", -2)).toBe("2026-08-08");
  });
  it("adds days for positive offsets (1 day after)", () => {
    expect(calcStepDueDate("2026-08-10", 1)).toBe("2026-08-11");
  });
  it("returns the anchor date for offset 0", () => {
    expect(calcStepDueDate("2026-08-10", 0)).toBe("2026-08-10");
  });
  it("crosses month boundaries", () => {
    expect(calcStepDueDate("2026-08-01", -3)).toBe("2026-07-29");
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test` — Expected: FAIL (module `./dates` not found).

- [ ] **Step 3: Implement dates util**

Create `src/lib/utils/dates.ts`:
```ts
import { addDays, format, parseISO } from "date-fns";

/** Due date for a workflow step, offset in days from the anchor task's due date. */
export function calcStepDueDate(anchorDueDate: string, offsetDays: number): string {
  return format(addDays(parseISO(anchorDueDate), offsetDays), "yyyy-MM-dd");
}
```

- [ ] **Step 4: Write failing tests for permissions**

Create `src/lib/utils/permissions.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { canManageTasks, canAssignTo } from "./permissions";

describe("canManageTasks", () => {
  it("allows founder and admin, denies member", () => {
    expect(canManageTasks("founder")).toBe(true);
    expect(canManageTasks("admin")).toBe(true);
    expect(canManageTasks("member")).toBe(false);
  });
});

describe("canAssignTo", () => {
  const admin = { id: "a1", role: "admin" as const };
  const founder = { id: "f1", role: "founder" as const };

  it("founder can assign to anyone", () => {
    expect(canAssignTo(founder, { id: "m9", admin_id: "a2" })).toBe(true);
  });
  it("admin can assign to their own members", () => {
    expect(canAssignTo(admin, { id: "m1", admin_id: "a1" })).toBe(true);
  });
  it("admin can assign to themselves", () => {
    expect(canAssignTo(admin, { id: "a1", admin_id: null })).toBe(true);
  });
  it("admin cannot assign to another admin's members", () => {
    expect(canAssignTo(admin, { id: "m2", admin_id: "a2" })).toBe(false);
  });
  it("member can never assign", () => {
    expect(
      canAssignTo({ id: "m1", role: "member" }, { id: "m1", admin_id: "a1" })
    ).toBe(false);
  });
});
```

- [ ] **Step 5: Run to verify failure, then implement**

Run: `npm test` — Expected: FAIL.

Create `src/lib/utils/permissions.ts`:
```ts
import type { Role } from "@/lib/types/database";

export function canManageTasks(role: Role): boolean {
  return role === "founder" || role === "admin";
}

export function canAssignTo(
  actor: { id: string; role: Role },
  target: { id: string; admin_id: string | null }
): boolean {
  if (actor.role === "founder") return true;
  if (actor.role === "admin")
    return target.id === actor.id || target.admin_id === actor.id;
  return false;
}
```

- [ ] **Step 6: Write failing tests for metrics**

Create `src/lib/utils/metrics.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { computeKpis, computeMemberMetrics, type MetricTask } from "./metrics";

const now = new Date("2026-07-20T12:00:00Z");

const tasks: MetricTask[] = [
  // completed on time (due 7/15, completed 7/14)
  { assignee_id: "m1", due_date: "2026-07-15", completed_at: "2026-07-14T10:00:00Z", is_terminal: true },
  // completed late (due 7/10, completed 7/12)
  { assignee_id: "m1", due_date: "2026-07-10", completed_at: "2026-07-12T10:00:00Z", is_terminal: true },
  // overdue open task (due 7/18, not done)
  { assignee_id: "m2", due_date: "2026-07-18", completed_at: null, is_terminal: false },
  // future open task
  { assignee_id: "m2", due_date: "2026-07-25", completed_at: null, is_terminal: false },
];

describe("computeKpis", () => {
  it("computes totals, completed, overdue, on-time rate", () => {
    const k = computeKpis(tasks, now);
    expect(k.total).toBe(4);
    expect(k.completed).toBe(2);
    expect(k.overdue).toBe(1);
    expect(k.onTimeRate).toBe(0.5); // 1 of 2 completed on time
  });
  it("onTimeRate is null with no completions", () => {
    expect(computeKpis([tasks[2]], now).onTimeRate).toBeNull();
  });
});

describe("computeMemberMetrics", () => {
  it("groups per assignee", () => {
    const rows = computeMemberMetrics(tasks, now);
    const m1 = rows.find((r) => r.assigneeId === "m1")!;
    expect(m1.total).toBe(2);
    expect(m1.completed).toBe(2);
    expect(m1.overdue).toBe(0);
    expect(m1.onTimeRate).toBe(0.5);
    const m2 = rows.find((r) => r.assigneeId === "m2")!;
    expect(m2.overdue).toBe(1);
    expect(m2.onTimeRate).toBeNull();
  });
  it("ignores unassigned tasks", () => {
    const rows = computeMemberMetrics(
      [{ assignee_id: null, due_date: "2026-07-01", completed_at: null, is_terminal: false }],
      now
    );
    expect(rows).toHaveLength(0);
  });
});
```

- [ ] **Step 7: Run to verify failure, then implement**

Run: `npm test` — Expected: FAIL.

Create `src/lib/utils/metrics.ts`:
```ts
import { endOfDay, isAfter, parseISO } from "date-fns";

export interface MetricTask {
  assignee_id: string | null;
  due_date: string; // yyyy-MM-dd
  completed_at: string | null;
  is_terminal: boolean;
}

export interface Kpis {
  total: number;
  completed: number;
  overdue: number;
  onTimeRate: number | null; // null when nothing completed
}

export interface MemberMetrics extends Kpis {
  assigneeId: string;
}

function isOverdue(t: MetricTask, now: Date): boolean {
  return !t.is_terminal && isAfter(now, endOfDay(parseISO(t.due_date)));
}

function isOnTime(t: MetricTask): boolean {
  return (
    t.completed_at !== null &&
    !isAfter(parseISO(t.completed_at), endOfDay(parseISO(t.due_date)))
  );
}

export function computeKpis(tasks: MetricTask[], now: Date): Kpis {
  const completedTasks = tasks.filter((t) => t.is_terminal);
  const onTime = completedTasks.filter(isOnTime).length;
  return {
    total: tasks.length,
    completed: completedTasks.length,
    overdue: tasks.filter((t) => isOverdue(t, now)).length,
    onTimeRate: completedTasks.length ? onTime / completedTasks.length : null,
  };
}

export function computeMemberMetrics(tasks: MetricTask[], now: Date): MemberMetrics[] {
  const byAssignee = new Map<string, MetricTask[]>();
  for (const t of tasks) {
    if (!t.assignee_id) continue;
    const list = byAssignee.get(t.assignee_id) ?? [];
    list.push(t);
    byAssignee.set(t.assignee_id, list);
  }
  return [...byAssignee.entries()].map(([assigneeId, list]) => ({
    assigneeId,
    ...computeKpis(list, now),
  }));
}
```

- [ ] **Step 8: Run all tests, verify pass, commit**

Run: `npm test` — Expected: ALL PASS.
```bash
git add src/lib/utils && git commit -m "feat: date offset, permission, and metrics utilities (TDD)"
```

---

### Task 6: Founder signup and login

**Files:**
- Create: `src/lib/actions/auth.ts`
- Create: `src/app/(auth)/layout.tsx`, `src/app/(auth)/login/page.tsx`, `src/app/(auth)/signup/page.tsx`
- Create: `src/app/auth/callback/route.ts`
- Modify: `src/app/page.tsx` (redirect to /tasks)

**Interfaces:**
- Consumes: `createAdminClient` (Task 4), `createClient` server (Task 4).
- Produces: Server Actions `signUpFounder(prevState, formData)`, `signIn(prevState, formData)`, `signOut()` — all return `{ error: string } | void` and redirect on success. `/auth/callback` route used by invite emails (Task 7).

- [ ] **Step 1: Write auth Server Actions**

Create `src/lib/actions/auth.ts`:
```ts
"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export interface ActionState {
  error?: string;
}

const signUpSchema = z.object({
  orgName: z.string().min(2, "Organization name is required"),
  fullName: z.string().min(2, "Your name is required"),
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export async function signUpFounder(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  const { orgName, fullName, email, password } = parsed.data;
  const admin = createAdminClient();

  const { data: created, error: userErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (userErr) return { error: userErr.message };

  const slug =
    orgName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") +
    "-" + crypto.randomUUID().slice(0, 6);

  const { data: org, error: orgErr } = await admin
    .from("organizations")
    .insert({ name: orgName, slug })
    .select()
    .single();
  if (orgErr) {
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: orgErr.message };
  }

  const { error: profErr } = await admin.from("profiles").insert({
    id: created.user.id,
    org_id: org.id,
    role: "founder",
    full_name: fullName,
    email,
  });
  if (profErr) return { error: profErr.message };

  const supabase = await createClient();
  await supabase.auth.signInWithPassword({ email, password });
  redirect("/dashboard");
}

const signInSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function signIn(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Enter a valid email and password" };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Invalid email or password" };
  redirect("/tasks");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
```

- [ ] **Step 2: Write the auth layout and pages**

Create `src/app/(auth)/layout.tsx`:
```tsx
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}
```

Create `src/app/(auth)/login/page.tsx`:
```tsx
"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signIn, type ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    signIn,
    {}
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign in to LeanTM</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" required />
          </div>
          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Signing in…" : "Sign in"}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            New agency? <Link className="underline" href="/signup">Create an organization</Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
```

Create `src/app/(auth)/signup/page.tsx`:
```tsx
"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signUpFounder, type ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function SignupPage() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    signUpFounder,
    {}
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>Create your organization</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="orgName">Organization name</Label>
            <Input id="orgName" name="orgName" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="fullName">Your full name</Label>
            <Input id="fullName" name="fullName" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password (8+ characters)</Label>
            <Input id="password" name="password" type="password" required minLength={8} />
          </div>
          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Creating…" : "Create organization"}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            Already have an account? <Link className="underline" href="/login">Sign in</Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 3: Write the auth callback route (used by invite emails)**

Create `src/app/auth/callback/route.ts`:
```ts
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/tasks";

  if (code) {
    const supabase = await createClient();
    await supabase.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL(next, origin));
}
```

- [ ] **Step 4: Replace the root page with a redirect**

Replace `src/app/page.tsx` with:
```tsx
import { redirect } from "next/navigation";

export default function Home() {
  redirect("/tasks");
}
```

- [ ] **Step 5: Verify**

Run: `npm run build` — Expected: PASS.
Run dev server, visit `http://localhost:3000/signup`, create a founder account with a real-looking email — Expected: redirected to `/dashboard` (404 for now — page comes in Task 8; the redirect itself is the success signal). Check Supabase Dashboard: `organizations` row, `profiles` row with role `founder`, and 4 rows in `task_states` (seed trigger).

- [ ] **Step 6: Commit**

```bash
git add src && git commit -m "feat: founder signup with org creation, login, auth callback"
```

---

### Task 7: Invitations and accept-invite flow

**Files:**
- Create: `src/lib/actions/invites.ts`
- Create: `src/app/accept-invite/page.tsx`

**Interfaces:**
- Consumes: `getCurrentProfile` (Task 4), `createAdminClient` (Task 4), `Invitation` type.
- Produces: Server Actions `inviteUser(prevState, formData)` (fields: `email`, `role`, optional `adminId`), `acceptInvite(prevState, formData)` (fields: `token`, `fullName`, `password`). Members-settings UI in Task 11 consumes `inviteUser`.

- [ ] **Step 1: Write invitation Server Actions**

Create `src/lib/actions/invites.ts`:
```ts
"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth";
import type { ActionState } from "@/lib/actions/auth";

const inviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(["admin", "member"]),
  adminId: z.string().uuid().optional().or(z.literal("")),
});

export async function inviteUser(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Enter a valid email and role" };
  const { email, role } = parsed.data;
  let adminId = parsed.data.adminId || null;

  // Permission rules
  if (profile.role === "member") return { error: "Not allowed" };
  if (profile.role === "admin") {
    if (role !== "member") return { error: "Admins can only invite team members" };
    adminId = profile.id; // members invited by an admin always report to them
  }
  if (profile.role === "founder" && role === "member" && !adminId) {
    return { error: "Choose which admin this member reports to" };
  }
  if (role === "admin") adminId = null;

  const admin = createAdminClient();
  const { data: invitation, error: invErr } = await admin
    .from("invitations")
    .insert({
      org_id: profile.org_id,
      email,
      role,
      invited_by: profile.id,
      admin_id: adminId,
    })
    .select()
    .single();
  if (invErr) return { error: invErr.message };

  const redirectTo = `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=${encodeURIComponent(
    `/accept-invite?token=${invitation.token}`
  )}`;
  const { error: mailErr } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo,
  });
  if (mailErr) return { error: mailErr.message };

  revalidatePath("/settings/members");
  return {};
}

const acceptSchema = z.object({
  token: z.string().uuid(),
  fullName: z.string().min(2, "Your name is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export async function acceptInvite(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = acceptSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { token, fullName, password } = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Open the invitation link from your email first." };

  const admin = createAdminClient();
  const { data: inv } = await admin
    .from("invitations")
    .select("*")
    .eq("token", token)
    .is("accepted_at", null)
    .gt("expires_at", new Date().toISOString())
    .single();
  if (!inv || inv.email.toLowerCase() !== (user.email ?? "").toLowerCase()) {
    return { error: "This invitation is invalid or has expired." };
  }

  const { error: pwErr } = await supabase.auth.updateUser({ password });
  if (pwErr) return { error: pwErr.message };

  const { error: profErr } = await admin.from("profiles").insert({
    id: user.id,
    org_id: inv.org_id,
    role: inv.role,
    full_name: fullName,
    email: inv.email,
    admin_id: inv.admin_id,
  });
  if (profErr) return { error: profErr.message };

  await admin
    .from("invitations")
    .update({ accepted_at: new Date().toISOString() })
    .eq("id", inv.id);

  redirect(inv.role === "member" ? "/tasks" : "/dashboard");
}
```

- [ ] **Step 2: Write the accept-invite page**

Create `src/app/accept-invite/page.tsx`:
```tsx
"use client";

import { Suspense } from "react";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { acceptInvite } from "@/lib/actions/invites";
import type { ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function AcceptInviteForm() {
  const token = useSearchParams().get("token") ?? "";
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    acceptInvite,
    {}
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>Join your team on LeanTM</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          <input type="hidden" name="token" value={token} />
          <div className="space-y-2">
            <Label htmlFor="fullName">Your full name</Label>
            <Input id="fullName" name="fullName" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Choose a password (8+ characters)</Label>
            <Input id="password" name="password" type="password" required minLength={8} />
          </div>
          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Joining…" : "Join team"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export default function AcceptInvitePage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-sm">
        <Suspense>
          <AcceptInviteForm />
        </Suspense>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Verify build and commit**

Run: `npm run build` — Expected: PASS. (Full invite E2E is verified in Task 18 after the members UI exists.)
```bash
git add src && git commit -m "feat: invitation server actions and accept-invite flow"
```

---

### Task 8: Authenticated app shell

**Files:**
- Create: `src/app/(app)/layout.tsx`
- Create: `src/components/layout/sidebar.tsx`
- Create: `src/components/layout/signout-button.tsx`
- Create: `src/app/(app)/dashboard/page.tsx` (placeholder — real content in Task 17)

**Interfaces:**
- Consumes: `getCurrentProfile` (Task 4), `signOut` action (Task 6).
- Produces: `(app)` route group layout that all app pages (Tasks 9–17) render inside. `Sidebar` receives `role: Role` and `fullName: string` props.

- [ ] **Step 1: Write the sidebar**

Create `src/components/layout/sidebar.tsx`:
```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/types/database";
import { cn } from "@/lib/utils";
import { SignOutButton } from "@/components/layout/signout-button";

const links: { href: string; label: string; roles: Role[] }[] = [
  { href: "/dashboard", label: "Dashboard", roles: ["founder", "admin"] },
  { href: "/tasks", label: "Tasks", roles: ["founder", "admin", "member"] },
  { href: "/calendar", label: "Calendar", roles: ["founder", "admin", "member"] },
  { href: "/workflows", label: "Workflows", roles: ["founder", "admin"] },
  { href: "/settings/states", label: "Task states", roles: ["founder", "admin"] },
  { href: "/settings/teams", label: "Teams", roles: ["founder"] },
  { href: "/settings/members", label: "Members", roles: ["founder", "admin"] },
  { href: "/settings/clients", label: "Clients", roles: ["founder", "admin"] },
];

export function Sidebar({ role, fullName }: { role: Role; fullName: string }) {
  const pathname = usePathname();
  return (
    <aside className="flex w-56 shrink-0 flex-col border-r bg-background p-4">
      <div className="mb-6 text-lg font-bold">LeanTM</div>
      <nav className="flex flex-1 flex-col gap-1">
        {links
          .filter((l) => l.roles.includes(role))
          .map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                "rounded-md px-3 py-2 text-sm hover:bg-muted",
                pathname.startsWith(l.href) && "bg-muted font-medium"
              )}
            >
              {l.label}
            </Link>
          ))}
      </nav>
      <div className="mt-4 border-t pt-4">
        <p className="mb-2 truncate text-sm text-muted-foreground">{fullName}</p>
        <SignOutButton />
      </div>
    </aside>
  );
}
```

Create `src/components/layout/signout-button.tsx`:
```tsx
"use client";

import { signOut } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  return (
    <form action={signOut}>
      <Button variant="outline" size="sm" className="w-full">
        Sign out
      </Button>
    </form>
  );
}
```

- [ ] **Step 2: Write the app layout**

Create `src/app/(app)/layout.tsx`:
```tsx
import { getCurrentProfile } from "@/lib/auth";
import { Sidebar } from "@/components/layout/sidebar";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getCurrentProfile();
  return (
    <div className="flex min-h-screen">
      <Sidebar role={profile.role} fullName={profile.full_name} />
      <main className="flex-1 overflow-x-auto p-6">{children}</main>
    </div>
  );
}
```

- [ ] **Step 3: Placeholder dashboard page**

Create `src/app/(app)/dashboard/page.tsx`:
```tsx
import { getCurrentProfile, requireRole } from "@/lib/auth";

export default async function DashboardPage() {
  const profile = await getCurrentProfile();
  requireRole(profile, ["founder", "admin"]);
  return <h1 className="text-2xl font-semibold">Dashboard</h1>;
}
```

- [ ] **Step 4: Verify**

Run: `npm run build` — Expected: PASS. In dev, sign in as the founder: sidebar shows all links; `/dashboard` renders the heading.

- [ ] **Step 5: Commit**

```bash
git add src && git commit -m "feat: authenticated app shell with role-aware sidebar"
```

---

### Task 9: Settings — task states CRUD

**Files:**
- Create: `src/lib/actions/states.ts`
- Create: `src/app/(app)/settings/states/page.tsx`
- Create: `src/components/settings/state-form.tsx`, `src/components/settings/state-row.tsx`

**Interfaces:**
- Consumes: `getCurrentProfile`, `canManageTasks` (role check), `TaskState` type.
- Produces: Server Actions `createState`, `updateState`, `deleteState`, `moveState(stateId, direction)`.

- [ ] **Step 1: Write state Server Actions**

Create `src/lib/actions/states.ts`:
```ts
"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { canManageTasks } from "@/lib/utils/permissions";
import type { ActionState } from "@/lib/actions/auth";
import type { TaskState } from "@/lib/types/database";

const stateSchema = z.object({
  name: z.string().min(1, "Name is required"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a color"),
  isTerminal: z.coerce.boolean().optional(),
});

export async function createState(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const parsed = stateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data: last } = await supabase
    .from("task_states")
    .select("position")
    .eq("org_id", profile.org_id)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await supabase.from("task_states").insert({
    org_id: profile.org_id,
    name: parsed.data.name,
    color: parsed.data.color,
    is_terminal: parsed.data.isTerminal ?? false,
    position: (last?.position ?? -1) + 1,
  });
  if (error) return { error: error.message };
  revalidatePath("/settings/states");
  return {};
}

export async function deleteState(stateId: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const supabase = await createClient();

  const { count } = await supabase
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("state_id", stateId);
  if (count && count > 0)
    return { error: "Cannot delete a state that tasks are using" };

  const { error } = await supabase.from("task_states").delete().eq("id", stateId);
  if (error) return { error: error.message };
  revalidatePath("/settings/states");
  return {};
}

export async function moveState(
  stateId: string,
  direction: "up" | "down"
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const supabase = await createClient();

  const { data: states } = await supabase
    .from("task_states")
    .select("*")
    .eq("org_id", profile.org_id)
    .order("position");
  if (!states) return { error: "Not found" };

  const idx = states.findIndex((s: TaskState) => s.id === stateId);
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= states.length) return {};

  const a = states[idx];
  const b = states[swapIdx];
  await supabase.from("task_states").update({ position: b.position }).eq("id", a.id);
  await supabase.from("task_states").update({ position: a.position }).eq("id", b.id);
  revalidatePath("/settings/states");
  return {};
}
```

- [ ] **Step 2: Write the page and components**

Create `src/components/settings/state-form.tsx`:
```tsx
"use client";

import { useActionState } from "react";
import { createState } from "@/lib/actions/states";
import type { ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function StateForm() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    createState,
    {}
  );
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <div>
        <Label htmlFor="name">New state</Label>
        <Input id="name" name="name" placeholder="e.g. In Review" required />
      </div>
      <div>
        <Label htmlFor="color">Color</Label>
        <Input id="color" name="color" type="color" defaultValue="#3b82f6" className="h-9 w-16 p-1" />
      </div>
      <label className="flex items-center gap-2 pb-2 text-sm">
        <input type="checkbox" name="isTerminal" value="true" /> Counts as done
      </label>
      <Button type="submit" disabled={pending}>Add state</Button>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
```

Create `src/components/settings/state-row.tsx`:
```tsx
"use client";

import { deleteState, moveState } from "@/lib/actions/states";
import type { TaskState } from "@/lib/types/database";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function StateRow({ state }: { state: TaskState }) {
  return (
    <div className="flex items-center gap-3 rounded-md border p-3">
      <span className="h-4 w-4 rounded-full" style={{ backgroundColor: state.color }} />
      <span className="flex-1 font-medium">{state.name}</span>
      {state.is_terminal && <Badge variant="secondary">Done state</Badge>}
      <Button variant="ghost" size="sm" onClick={() => moveState(state.id, "up")}>↑</Button>
      <Button variant="ghost" size="sm" onClick={() => moveState(state.id, "down")}>↓</Button>
      <Button
        variant="ghost"
        size="sm"
        className="text-red-600"
        onClick={async () => {
          const res = await deleteState(state.id);
          if (res.error) alert(res.error);
        }}
      >
        Delete
      </Button>
    </div>
  );
}
```

Create `src/app/(app)/settings/states/page.tsx`:
```tsx
import { getCurrentProfile, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StateForm } from "@/components/settings/state-form";
import { StateRow } from "@/components/settings/state-row";
import type { TaskState } from "@/lib/types/database";

export default async function StatesPage() {
  const profile = await getCurrentProfile();
  requireRole(profile, ["founder", "admin"]);
  const supabase = await createClient();
  const { data: states } = await supabase
    .from("task_states")
    .select("*")
    .order("position");

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">Task states</h1>
      <StateForm />
      <div className="space-y-2">
        {(states as TaskState[] | null)?.map((s) => (
          <StateRow key={s.id} state={s} />
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Verify**

Run: `npm run build` — Expected: PASS. In dev as founder: `/settings/states` shows the 4 seeded states; add "In Review", reorder it, delete it.

- [ ] **Step 4: Commit**

```bash
git add src && git commit -m "feat: task states settings CRUD with reordering"
```

---

### Task 10: Settings — teams CRUD (founder only)

**Files:**
- Create: `src/lib/actions/teams.ts`
- Create: `src/app/(app)/settings/teams/page.tsx`
- Create: `src/components/settings/team-card.tsx`, `src/components/settings/team-form.tsx`

**Interfaces:**
- Consumes: `getCurrentProfile`, `Team`, `Profile` types.
- Produces: Server Actions `createTeam`, `deleteTeam`, `addTeamMember(teamId, profileId)`, `removeTeamMember(teamId, profileId)`.

- [ ] **Step 1: Write team Server Actions**

Create `src/lib/actions/teams.ts`:
```ts
"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import type { ActionState } from "@/lib/actions/auth";

export async function createTeam(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (profile.role !== "founder") return { error: "Only the founder can manage teams" };
  const parsed = z.object({ name: z.string().min(1) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Team name is required" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("teams")
    .insert({ org_id: profile.org_id, name: parsed.data.name });
  if (error) return { error: error.message };
  revalidatePath("/settings/teams");
  return {};
}

export async function deleteTeam(teamId: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (profile.role !== "founder") return { error: "Not allowed" };
  const supabase = await createClient();
  const { error } = await supabase.from("teams").delete().eq("id", teamId);
  if (error) return { error: error.message };
  revalidatePath("/settings/teams");
  return {};
}

export async function addTeamMember(
  teamId: string,
  profileId: string
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (profile.role !== "founder") return { error: "Not allowed" };
  const supabase = await createClient();
  const { error } = await supabase
    .from("team_members")
    .insert({ team_id: teamId, profile_id: profileId });
  if (error) return { error: error.message };
  revalidatePath("/settings/teams");
  return {};
}

export async function removeTeamMember(
  teamId: string,
  profileId: string
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (profile.role !== "founder") return { error: "Not allowed" };
  const supabase = await createClient();
  const { error } = await supabase
    .from("team_members")
    .delete()
    .eq("team_id", teamId)
    .eq("profile_id", profileId);
  if (error) return { error: error.message };
  revalidatePath("/settings/teams");
  return {};
}
```

- [ ] **Step 2: Write the page and components**

Create `src/components/settings/team-form.tsx`:
```tsx
"use client";

import { useActionState } from "react";
import { createTeam } from "@/lib/actions/teams";
import type { ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function TeamForm() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    createTeam,
    {}
  );
  return (
    <form action={formAction} className="flex items-end gap-3">
      <Input name="name" placeholder="New team name" required className="max-w-xs" />
      <Button type="submit" disabled={pending}>Create team</Button>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
```

Create `src/components/settings/team-card.tsx`:
```tsx
"use client";

import { addTeamMember, removeTeamMember, deleteTeam } from "@/lib/actions/teams";
import type { Profile, Team } from "@/lib/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function TeamCard({
  team,
  members,
  candidates,
}: {
  team: Team;
  members: Profile[];
  candidates: Profile[]; // org profiles not yet on this team
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-lg">{team.name}</CardTitle>
        <Button
          variant="ghost"
          size="sm"
          className="text-red-600"
          onClick={() => deleteTeam(team.id)}
        >
          Delete team
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {members.map((m) => (
          <div key={m.id} className="flex items-center justify-between text-sm">
            <span>{m.full_name}</span>
            <Button variant="ghost" size="sm" onClick={() => removeTeamMember(team.id, m.id)}>
              Remove
            </Button>
          </div>
        ))}
        {candidates.length > 0 && (
          <select
            className="w-full rounded-md border p-2 text-sm"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) addTeamMember(team.id, e.target.value);
              e.target.value = "";
            }}
          >
            <option value="" disabled>Add a member…</option>
            {candidates.map((p) => (
              <option key={p.id} value={p.id}>{p.full_name}</option>
            ))}
          </select>
        )}
      </CardContent>
    </Card>
  );
}
```

Create `src/app/(app)/settings/teams/page.tsx`:
```tsx
import { getCurrentProfile, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TeamForm } from "@/components/settings/team-form";
import { TeamCard } from "@/components/settings/team-card";
import type { Profile, Team } from "@/lib/types/database";

export default async function TeamsPage() {
  const profile = await getCurrentProfile();
  requireRole(profile, ["founder"]);
  const supabase = await createClient();

  const [{ data: teams }, { data: profiles }, { data: memberships }] =
    await Promise.all([
      supabase.from("teams").select("*").order("created_at"),
      supabase.from("profiles").select("*").eq("is_active", true),
      supabase.from("team_members").select("*"),
    ]);

  const allProfiles = (profiles ?? []) as Profile[];
  const links = (memberships ?? []) as { team_id: string; profile_id: string }[];

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">Teams</h1>
      <TeamForm />
      <div className="space-y-4">
        {((teams ?? []) as Team[]).map((team) => {
          const memberIds = new Set(
            links.filter((l) => l.team_id === team.id).map((l) => l.profile_id)
          );
          return (
            <TeamCard
              key={team.id}
              team={team}
              members={allProfiles.filter((p) => memberIds.has(p.id))}
              candidates={allProfiles.filter((p) => !memberIds.has(p.id))}
            />
          );
        })}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Verify**

Run: `npm run build` — Expected: PASS. In dev as founder: create a team, add yourself, remove yourself, delete the team.

- [ ] **Step 4: Commit**

```bash
git add src && git commit -m "feat: teams settings CRUD with membership management"
```

---

### Task 11: Settings — members (invite, list, deactivate)

**Files:**
- Create: `src/lib/actions/members.ts`
- Create: `src/app/(app)/settings/members/page.tsx`
- Create: `src/components/settings/invite-form.tsx`, `src/components/settings/member-row.tsx`

**Interfaces:**
- Consumes: `inviteUser` (Task 7), `getCurrentProfile`, `Profile`, `Invitation` types.
- Produces: Server Action `setMemberActive(profileId, isActive)`.

- [ ] **Step 1: Write member Server Action**

Create `src/lib/actions/members.ts`:
```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import type { ActionState } from "@/lib/actions/auth";

export async function setMemberActive(
  profileId: string,
  isActive: boolean
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (profile.role === "member") return { error: "Not allowed" };
  if (profileId === profile.id) return { error: "You cannot deactivate yourself" };

  const supabase = await createClient();
  // RLS restricts admins to their own members; founders to their org.
  const { error } = await supabase
    .from("profiles")
    .update({ is_active: isActive })
    .eq("id", profileId);
  if (error) return { error: error.message };
  revalidatePath("/settings/members");
  return {};
}
```

- [ ] **Step 2: Write invite form component**

Create `src/components/settings/invite-form.tsx`:
```tsx
"use client";

import { useActionState } from "react";
import { inviteUser } from "@/lib/actions/invites";
import type { ActionState } from "@/lib/actions/auth";
import type { Profile, Role } from "@/lib/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function InviteForm({
  actorRole,
  admins,
}: {
  actorRole: Role;
  admins: Profile[];
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    inviteUser,
    {}
  );
  const isFounder = actorRole === "founder";
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3 rounded-md border p-4">
      <div>
        <Label htmlFor="email">Invite by email</Label>
        <Input id="email" name="email" type="email" required className="w-64" />
      </div>
      {isFounder ? (
        <>
          <div>
            <Label htmlFor="role">Role</Label>
            <select id="role" name="role" className="block h-9 rounded-md border px-2 text-sm">
              <option value="admin">Admin</option>
              <option value="member">Team member</option>
            </select>
          </div>
          <div>
            <Label htmlFor="adminId">Reports to (for members)</Label>
            <select id="adminId" name="adminId" className="block h-9 rounded-md border px-2 text-sm" defaultValue="">
              <option value="">—</option>
              {admins.map((a) => (
                <option key={a.id} value={a.id}>{a.full_name}</option>
              ))}
            </select>
          </div>
        </>
      ) : (
        <input type="hidden" name="role" value="member" />
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Send invite"}
      </Button>
      {state.error && <p className="w-full text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
```

- [ ] **Step 3: Write member row and page**

Create `src/components/settings/member-row.tsx`:
```tsx
"use client";

import { setMemberActive } from "@/lib/actions/members";
import type { Profile } from "@/lib/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function MemberRow({
  member,
  adminName,
  canManage,
}: {
  member: Profile;
  adminName: string | null;
  canManage: boolean;
}) {
  return (
    <div className="flex items-center gap-3 rounded-md border p-3 text-sm">
      <div className="flex-1">
        <p className="font-medium">{member.full_name}</p>
        <p className="text-muted-foreground">{member.email}</p>
      </div>
      <Badge variant={member.role === "member" ? "secondary" : "default"}>
        {member.role}
      </Badge>
      {adminName && <span className="text-muted-foreground">→ {adminName}</span>}
      {!member.is_active && <Badge variant="destructive">Inactive</Badge>}
      {canManage && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setMemberActive(member.id, !member.is_active)}
        >
          {member.is_active ? "Deactivate" : "Reactivate"}
        </Button>
      )}
    </div>
  );
}
```

Create `src/app/(app)/settings/members/page.tsx`:
```tsx
import { getCurrentProfile, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { InviteForm } from "@/components/settings/invite-form";
import { MemberRow } from "@/components/settings/member-row";
import type { Invitation, Profile } from "@/lib/types/database";

export default async function MembersPage() {
  const profile = await getCurrentProfile();
  requireRole(profile, ["founder", "admin"]);
  const supabase = await createClient();

  const [{ data: profiles }, { data: invitations }] = await Promise.all([
    supabase.from("profiles").select("*").order("created_at"),
    supabase
      .from("invitations")
      .select("*")
      .is("accepted_at", null)
      .gt("expires_at", new Date().toISOString()),
  ]);

  const all = (profiles ?? []) as Profile[];
  const admins = all.filter((p) => p.role === "admin" && p.is_active);
  const visible =
    profile.role === "founder"
      ? all
      : all.filter((p) => p.admin_id === profile.id || p.id === profile.id);
  const nameOf = (id: string | null) =>
    all.find((p) => p.id === id)?.full_name ?? null;

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">Members</h1>
      <InviteForm actorRole={profile.role} admins={admins} />
      <div className="space-y-2">
        {visible.map((m) => (
          <MemberRow
            key={m.id}
            member={m}
            adminName={nameOf(m.admin_id)}
            canManage={
              m.id !== profile.id &&
              (profile.role === "founder" || m.admin_id === profile.id)
            }
          />
        ))}
      </div>
      {(invitations ?? []).length > 0 && (
        <div>
          <h2 className="mb-2 text-lg font-medium">Pending invitations</h2>
          <div className="space-y-2">
            {((invitations ?? []) as Invitation[]).map((i) => (
              <div key={i.id} className="rounded-md border p-3 text-sm text-muted-foreground">
                {i.email} — invited as {i.role}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Verify**

Run: `npm run build` — Expected: PASS. In dev as founder: invite an admin email — pending invitation appears and Supabase sends the invite email. (Full accept flow verified in Task 18.)

- [ ] **Step 5: Commit**

```bash
git add src && git commit -m "feat: members settings with invite and deactivate"
```

---

### Task 12: Settings — clients CRUD

**Files:**
- Create: `src/lib/actions/clients.ts`
- Create: `src/app/(app)/settings/clients/page.tsx`
- Create: `src/components/settings/client-form.tsx`, `src/components/settings/client-row.tsx`

**Interfaces:**
- Consumes: `getCurrentProfile`, `canManageTasks`, `Client` type.
- Produces: Server Actions `createClientRecord`, `deleteClientRecord`. (Named `*Record` to avoid clashing with Supabase's `createClient`.)

- [ ] **Step 1: Write client Server Actions**

Create `src/lib/actions/clients.ts`:
```ts
"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { canManageTasks } from "@/lib/utils/permissions";
import type { ActionState } from "@/lib/actions/auth";

const clientSchema = z.object({
  name: z.string().min(1, "Client name is required"),
  contactEmail: z.string().email().optional().or(z.literal("")),
});

export async function createClientRecord(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const parsed = clientSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.from("clients").insert({
    org_id: profile.org_id,
    name: parsed.data.name,
    contact_email: parsed.data.contactEmail || null,
  });
  if (error) return { error: error.message };
  revalidatePath("/settings/clients");
  return {};
}

export async function deleteClientRecord(clientId: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const supabase = await createClient();
  const { error } = await supabase.from("clients").delete().eq("id", clientId);
  if (error) return { error: error.message };
  revalidatePath("/settings/clients");
  return {};
}
```

- [ ] **Step 2: Write the page and components**

Create `src/components/settings/client-form.tsx`:
```tsx
"use client";

import { useActionState } from "react";
import { createClientRecord } from "@/lib/actions/clients";
import type { ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ClientForm() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    createClientRecord,
    {}
  );
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <div>
        <Label htmlFor="name">Client name</Label>
        <Input id="name" name="name" required />
      </div>
      <div>
        <Label htmlFor="contactEmail">Contact email (optional)</Label>
        <Input id="contactEmail" name="contactEmail" type="email" />
      </div>
      <Button type="submit" disabled={pending}>Add client</Button>
      {state.error && <p className="w-full text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
```

Create `src/components/settings/client-row.tsx`:
```tsx
"use client";

import { deleteClientRecord } from "@/lib/actions/clients";
import type { Client } from "@/lib/types/database";
import { Button } from "@/components/ui/button";

export function ClientRow({ client }: { client: Client }) {
  return (
    <div className="flex items-center gap-3 rounded-md border p-3 text-sm">
      <div className="flex-1">
        <p className="font-medium">{client.name}</p>
        {client.contact_email && (
          <p className="text-muted-foreground">{client.contact_email}</p>
        )}
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="text-red-600"
        onClick={async () => {
          const res = await deleteClientRecord(client.id);
          if (res.error) alert(res.error);
        }}
      >
        Delete
      </Button>
    </div>
  );
}
```

Create `src/app/(app)/settings/clients/page.tsx`:
```tsx
import { getCurrentProfile, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ClientForm } from "@/components/settings/client-form";
import { ClientRow } from "@/components/settings/client-row";
import type { Client } from "@/lib/types/database";

export default async function ClientsPage() {
  const profile = await getCurrentProfile();
  requireRole(profile, ["founder", "admin"]);
  const supabase = await createClient();
  const { data: clients } = await supabase
    .from("clients")
    .select("*")
    .order("name");

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">Clients</h1>
      <ClientForm />
      <div className="space-y-2">
        {((clients ?? []) as Client[]).map((c) => (
          <ClientRow key={c.id} client={c} />
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Verify**

Run: `npm run build` — Expected: PASS. In dev: add and delete a client.

- [ ] **Step 4: Commit**

```bash
git add src && git commit -m "feat: clients settings CRUD"
```

---

### Task 13: Task Server Actions

**Files:**
- Create: `src/lib/actions/tasks.ts`

**Interfaces:**
- Consumes: `getCurrentProfile`, `canManageTasks`, `canAssignTo` (Task 5), `calcStepDueDate` (Task 5).
- Produces:
  - `createTask(prevState, formData)` — fields: `title`, `description?`, `assigneeId?`, `clientId?`, `stateId`, `dueDate` (yyyy-MM-dd), `workflowId?`. Applying a workflow generates one child task per step.
  - `updateTask(prevState, formData)` — same fields plus `taskId`; founder/admin only.
  - `changeTaskState(taskId: string, stateId: string)` — the only mutation members may perform, and only on their own tasks.
  - `deleteTask(taskId: string)` — founder/admin only.

- [ ] **Step 1: Write the task actions**

Create `src/lib/actions/tasks.ts`:
```ts
"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { canManageTasks, canAssignTo } from "@/lib/utils/permissions";
import { calcStepDueDate } from "@/lib/utils/dates";
import type { ActionState } from "@/lib/actions/auth";
import type { WorkflowStep } from "@/lib/types/database";

const taskSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  assigneeId: z.string().uuid().optional().or(z.literal("")),
  clientId: z.string().uuid().optional().or(z.literal("")),
  stateId: z.string().uuid(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a due date"),
  workflowId: z.string().uuid().optional().or(z.literal("")),
});

async function checkAssigneeScope(
  profile: { id: string; role: "founder" | "admin" | "member" },
  assigneeId: string
): Promise<string | null> {
  const supabase = await createClient();
  const { data: target } = await supabase
    .from("profiles")
    .select("id, admin_id")
    .eq("id", assigneeId)
    .single();
  if (!target) return "Assignee not found";
  if (!canAssignTo(profile, target))
    return "You can only assign tasks to your own team members";
  return null;
}

export async function createTask(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const parsed = taskSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  if (d.assigneeId) {
    const scopeErr = await checkAssigneeScope(profile, d.assigneeId);
    if (scopeErr) return { error: scopeErr };
  }

  const supabase = await createClient();
  const { data: task, error } = await supabase
    .from("tasks")
    .insert({
      org_id: profile.org_id,
      title: d.title,
      description: d.description || null,
      created_by: profile.id,
      assignee_id: d.assigneeId || null,
      client_id: d.clientId || null,
      state_id: d.stateId,
      due_date: d.dueDate,
      workflow_id: d.workflowId || null,
    })
    .select()
    .single();
  if (error) return { error: error.message };

  // Applying a workflow: generate one child task per step with offset due dates.
  // Children start unassigned — the responsible team's admin assigns them.
  if (d.workflowId) {
    const { data: steps } = await supabase
      .from("workflow_steps")
      .select("*")
      .eq("workflow_id", d.workflowId)
      .order("position");
    if (steps && steps.length > 0) {
      const children = (steps as WorkflowStep[]).map((s) => ({
        org_id: profile.org_id,
        title: `${d.title} — ${s.title}`,
        created_by: profile.id,
        state_id: d.stateId,
        client_id: d.clientId || null,
        due_date: calcStepDueDate(d.dueDate, s.due_date_offset_days),
        workflow_id: d.workflowId,
        parent_task_id: task.id,
        workflow_step_position: s.position,
      }));
      const { error: childErr } = await supabase.from("tasks").insert(children);
      if (childErr) return { error: childErr.message };
    }
  }

  revalidatePath("/tasks");
  revalidatePath("/calendar");
  return {};
}

const updateSchema = taskSchema.extend({ taskId: z.string().uuid() });

export async function updateTask(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const parsed = updateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  if (d.assigneeId) {
    const scopeErr = await checkAssigneeScope(profile, d.assigneeId);
    if (scopeErr) return { error: scopeErr };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("tasks")
    .update({
      title: d.title,
      description: d.description || null,
      assignee_id: d.assigneeId || null,
      client_id: d.clientId || null,
      state_id: d.stateId,
      due_date: d.dueDate,
    })
    .eq("id", d.taskId);
  if (error) return { error: error.message };
  revalidatePath("/tasks");
  revalidatePath("/calendar");
  return {};
}

export async function changeTaskState(
  taskId: string,
  stateId: string
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  const supabase = await createClient();

  const { data: task } = await supabase
    .from("tasks")
    .select("id, assignee_id")
    .eq("id", taskId)
    .single();
  if (!task) return { error: "Task not found" };
  // Members may ONLY change state, and only on tasks assigned to them.
  if (profile.role === "member" && task.assignee_id !== profile.id) {
    return { error: "You can only update your own tasks" };
  }

  const { error } = await supabase
    .from("tasks")
    .update({ state_id: stateId })
    .eq("id", taskId);
  if (error) return { error: error.message };
  revalidatePath("/tasks");
  revalidatePath("/calendar");
  revalidatePath("/dashboard");
  return {};
}

export async function deleteTask(taskId: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").delete().eq("id", taskId);
  if (error) return { error: error.message };
  revalidatePath("/tasks");
  revalidatePath("/calendar");
  return {};
}
```

- [ ] **Step 2: Verify build and commit**

Run: `npm run build` — Expected: PASS.
```bash
git add src && git commit -m "feat: task server actions with workflow child generation"
```

---

### Task 14: Tasks list view and detail slide-over

**Files:**
- Create: `src/app/(app)/tasks/page.tsx`
- Create: `src/components/tasks/task-filters.tsx`
- Create: `src/components/tasks/task-table.tsx`
- Create: `src/components/tasks/task-sheet.tsx`
- Create: `src/components/tasks/new-task-dialog.tsx`

**Interfaces:**
- Consumes: task actions (Task 13), all types.
- Produces: `TaskWithJoins` type exported from `task-table.tsx`:
  `Task & { assignee: { full_name: string } | null; state: TaskState; client: { name: string } | null }`.
  The calendar (Task 16) reuses the same join select string.

- [ ] **Step 1: Write the tasks page (server component with filters via searchParams)**

Create `src/app/(app)/tasks/page.tsx`:
```tsx
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { canManageTasks } from "@/lib/utils/permissions";
import { TaskFilters } from "@/components/tasks/task-filters";
import { TaskTable, type TaskWithJoins } from "@/components/tasks/task-table";
import { NewTaskDialog } from "@/components/tasks/new-task-dialog";
import type { Client, Profile, TaskState, Workflow } from "@/lib/types/database";

export const TASK_SELECT =
  "*, assignee:profiles!tasks_assignee_id_fkey(full_name), state:task_states(*), client:clients(name)";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; assignee?: string; client?: string }>;
}) {
  const params = await searchParams;
  const profile = await getCurrentProfile();
  const supabase = await createClient();

  let query = supabase.from("tasks").select(TASK_SELECT).order("due_date");
  if (params.state) query = query.eq("state_id", params.state);
  if (params.assignee) query = query.eq("assignee_id", params.assignee);
  if (params.client) query = query.eq("client_id", params.client);

  const [{ data: tasks }, { data: states }, { data: profiles }, { data: clients }, { data: workflows }] =
    await Promise.all([
      query,
      supabase.from("task_states").select("*").order("position"),
      supabase.from("profiles").select("*").eq("is_active", true),
      supabase.from("clients").select("*").order("name"),
      supabase.from("workflows").select("*").order("name"),
    ]);

  const manage = canManageTasks(profile.role);
  const assignables = ((profiles ?? []) as Profile[]).filter((p) =>
    profile.role === "founder"
      ? true
      : p.id === profile.id || p.admin_id === profile.id
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Tasks</h1>
        {manage && (
          <NewTaskDialog
            states={(states ?? []) as TaskState[]}
            assignables={assignables}
            clients={(clients ?? []) as Client[]}
            workflows={(workflows ?? []) as Workflow[]}
          />
        )}
      </div>
      <TaskFilters
        states={(states ?? []) as TaskState[]}
        profiles={(profiles ?? []) as Profile[]}
        clients={(clients ?? []) as Client[]}
      />
      <TaskTable
        tasks={(tasks ?? []) as unknown as TaskWithJoins[]}
        states={(states ?? []) as TaskState[]}
        assignables={assignables}
        clients={(clients ?? []) as Client[]}
        canManage={manage}
        currentUserId={profile.id}
      />
    </div>
  );
}
```

- [ ] **Step 2: Write the filters component**

Create `src/components/tasks/task-filters.tsx`:
```tsx
"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Client, Profile, TaskState } from "@/lib/types/database";

function FilterSelect({
  name,
  label,
  options,
}: {
  name: string;
  label: string;
  options: { id: string; name: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return (
    <select
      className="h-9 rounded-md border px-2 text-sm"
      value={searchParams.get(name) ?? ""}
      onChange={(e) => {
        const params = new URLSearchParams(searchParams);
        if (e.target.value) params.set(name, e.target.value);
        else params.delete(name);
        router.replace(`${pathname}?${params.toString()}`);
      }}
    >
      <option value="">{label}: all</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>{o.name}</option>
      ))}
    </select>
  );
}

export function TaskFilters({
  states,
  profiles,
  clients,
}: {
  states: TaskState[];
  profiles: Profile[];
  clients: Client[];
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <FilterSelect name="state" label="State" options={states} />
      <FilterSelect
        name="assignee"
        label="Assignee"
        options={profiles.map((p) => ({ id: p.id, name: p.full_name }))}
      />
      <FilterSelect name="client" label="Client" options={clients} />
    </div>
  );
}
```

- [ ] **Step 3: Write the task table with detail slide-over trigger**

Create `src/components/tasks/task-table.tsx`:
```tsx
"use client";

import { useState } from "react";
import type { Client, Profile, Task, TaskState } from "@/lib/types/database";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { TaskSheet } from "@/components/tasks/task-sheet";

export type TaskWithJoins = Task & {
  assignee: { full_name: string } | null;
  state: TaskState;
  client: { name: string } | null;
};

export function TaskTable({
  tasks,
  states,
  assignables,
  clients,
  canManage,
  currentUserId,
}: {
  tasks: TaskWithJoins[];
  states: TaskState[];
  assignables: Profile[];
  clients: Client[];
  canManage: boolean;
  currentUserId: string;
}) {
  const [selected, setSelected] = useState<TaskWithJoins | null>(null);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Title</TableHead>
            <TableHead>Assignee</TableHead>
            <TableHead>Client</TableHead>
            <TableHead>State</TableHead>
            <TableHead>Due</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tasks.map((t) => (
            <TableRow
              key={t.id}
              className="cursor-pointer"
              onClick={() => setSelected(t)}
            >
              <TableCell className="font-medium">
                {t.parent_task_id && <span className="mr-1 text-muted-foreground">↳</span>}
                {t.title}
              </TableCell>
              <TableCell>{t.assignee?.full_name ?? <span className="text-muted-foreground">Unassigned</span>}</TableCell>
              <TableCell>{t.client?.name ?? "—"}</TableCell>
              <TableCell>
                <Badge style={{ backgroundColor: t.state.color }} className="text-white">
                  {t.state.name}
                </Badge>
              </TableCell>
              <TableCell className={!t.state.is_terminal && t.due_date < today ? "text-red-600 font-medium" : ""}>
                {t.due_date}
              </TableCell>
            </TableRow>
          ))}
          {tasks.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="text-center text-muted-foreground">
                No tasks found
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      <TaskSheet
        task={selected}
        states={states}
        assignables={assignables}
        clients={clients}
        canManage={canManage}
        currentUserId={currentUserId}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
```

- [ ] **Step 4: Write the detail slide-over**

Create `src/components/tasks/task-sheet.tsx`:
```tsx
"use client";

import { useActionState } from "react";
import { changeTaskState, updateTask, deleteTask } from "@/lib/actions/tasks";
import type { ActionState } from "@/lib/actions/auth";
import type { Client, Profile, TaskState } from "@/lib/types/database";
import type { TaskWithJoins } from "@/components/tasks/task-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";

export function TaskSheet({
  task,
  states,
  assignables,
  clients,
  canManage,
  currentUserId,
  onClose,
}: {
  task: TaskWithJoins | null;
  states: TaskState[];
  assignables: Profile[];
  clients: Client[];
  canManage: boolean;
  currentUserId: string;
  onClose: () => void;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    updateTask,
    {}
  );
  if (!task) return null;
  const canChangeState = canManage || task.assignee_id === currentUserId;

  return (
    <Sheet open={!!task} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{task.title}</SheetTitle>
        </SheetHeader>
        <div className="space-y-4 p-4">
          {/* State selector — the one control members get */}
          <div className="space-y-2">
            <Label>State</Label>
            <select
              className="h-9 w-full rounded-md border px-2 text-sm"
              defaultValue={task.state_id}
              disabled={!canChangeState}
              onChange={async (e) => {
                const res = await changeTaskState(task.id, e.target.value);
                if (res.error) alert(res.error);
                else onClose();
              }}
            >
              {states.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          {canManage ? (
            <form action={formAction} className="space-y-4">
              <input type="hidden" name="taskId" value={task.id} />
              <input type="hidden" name="stateId" value={task.state_id} />
              <div className="space-y-2">
                <Label htmlFor="title">Title</Label>
                <Input id="title" name="title" defaultValue={task.title} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea id="description" name="description" defaultValue={task.description ?? ""} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="assigneeId">Assignee</Label>
                <select id="assigneeId" name="assigneeId" className="h-9 w-full rounded-md border px-2 text-sm" defaultValue={task.assignee_id ?? ""}>
                  <option value="">Unassigned</option>
                  {assignables.map((p) => (
                    <option key={p.id} value={p.id}>{p.full_name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="clientId">Client</Label>
                <select id="clientId" name="clientId" className="h-9 w-full rounded-md border px-2 text-sm" defaultValue={task.client_id ?? ""}>
                  <option value="">None</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="dueDate">Due date</Label>
                <Input id="dueDate" name="dueDate" type="date" defaultValue={task.due_date} required />
              </div>
              {state.error && <p className="text-sm text-red-600">{state.error}</p>}
              <div className="flex gap-2">
                <Button type="submit" disabled={pending}>Save</Button>
                <Button
                  type="button"
                  variant="outline"
                  className="text-red-600"
                  onClick={async () => {
                    if (!confirm("Delete this task?")) return;
                    const res = await deleteTask(task.id);
                    if (res.error) alert(res.error);
                    else onClose();
                  }}
                >
                  Delete
                </Button>
              </div>
            </form>
          ) : (
            task.description && (
              <p className="text-sm text-muted-foreground">{task.description}</p>
            )
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
```

- [ ] **Step 5: Write the new-task dialog**

Create `src/components/tasks/new-task-dialog.tsx`:
```tsx
"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import { createTask } from "@/lib/actions/tasks";
import type { ActionState } from "@/lib/actions/auth";
import type { Client, Profile, TaskState, Workflow } from "@/lib/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";

export function NewTaskDialog({
  states,
  assignables,
  clients,
  workflows,
}: {
  states: TaskState[];
  assignables: Profile[];
  clients: Client[];
  workflows: Workflow[];
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    createTask,
    {}
  );

  useEffect(() => {
    // Close the dialog after a successful submit (no error on a settled action)
    if (!pending && open && state.error === undefined && state !== undefined) return;
  }, [pending, open, state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>New task</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New task</DialogTitle>
        </DialogHeader>
        <form
          action={async (fd) => {
            formAction(fd);
            setOpen(false);
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input id="title" name="title" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" name="description" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="assigneeId">Assignee</Label>
              <select id="assigneeId" name="assigneeId" className="h-9 w-full rounded-md border px-2 text-sm" defaultValue="">
                <option value="">Unassigned</option>
                {assignables.map((p) => (
                  <option key={p.id} value={p.id}>{p.full_name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="stateId">State</Label>
              <select id="stateId" name="stateId" className="h-9 w-full rounded-md border px-2 text-sm" defaultValue={states[0]?.id}>
                {states.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="clientId">Client</Label>
              <select id="clientId" name="clientId" className="h-9 w-full rounded-md border px-2 text-sm" defaultValue="">
                <option value="">None</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="dueDate">Due date</Label>
              <Input id="dueDate" name="dueDate" type="date" required />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="workflowId">Workflow (optional — generates step tasks)</Label>
            <select id="workflowId" name="workflowId" className="h-9 w-full rounded-md border px-2 text-sm" defaultValue="">
              <option value="">None</option>
              {workflows.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </div>
          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Creating…" : "Create task"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 6: Verify**

Run: `npm run build` — Expected: PASS. In dev as founder: create a task (no workflow yet), see it in the list, open the slide-over, change its state to Done, edit its title, delete it.

- [ ] **Step 7: Commit**

```bash
git add src && git commit -m "feat: tasks list with filters, detail slide-over, create dialog"
```

---

### Task 15: Workflow builder

**Files:**
- Create: `src/lib/actions/workflows.ts`
- Create: `src/app/(app)/workflows/page.tsx`
- Create: `src/components/workflows/workflow-builder.tsx`
- Create: `src/components/workflows/workflow-card.tsx`

**Interfaces:**
- Consumes: `getCurrentProfile`, `canManageTasks`, `Workflow`, `WorkflowStep`, `Team` types.
- Produces: Server Actions `createWorkflow(prevState, formData)` (fields: `name`, `steps` as JSON string of `{ title, assigneeTeamId, offsetDays }[]`), `deleteWorkflow(workflowId)`.

- [ ] **Step 1: Write workflow Server Actions**

Create `src/lib/actions/workflows.ts`:
```ts
"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { canManageTasks } from "@/lib/utils/permissions";
import type { ActionState } from "@/lib/actions/auth";

const stepSchema = z.object({
  title: z.string().min(1),
  assigneeTeamId: z.string().uuid().nullable(),
  offsetDays: z.number().int().min(-365).max(365),
});

const workflowSchema = z.object({
  name: z.string().min(1, "Workflow name is required"),
  steps: z.string().transform((s, ctx) => {
    try {
      const parsed = z.array(stepSchema).min(1).parse(JSON.parse(s));
      return parsed;
    } catch {
      ctx.addIssue({ code: "custom", message: "Add at least one valid step" });
      return z.NEVER;
    }
  }),
});

export async function createWorkflow(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const parsed = workflowSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data: workflow, error } = await supabase
    .from("workflows")
    .insert({ org_id: profile.org_id, name: parsed.data.name, created_by: profile.id })
    .select()
    .single();
  if (error) return { error: error.message };

  const rows = parsed.data.steps.map((s, i) => ({
    workflow_id: workflow.id,
    position: i,
    title: s.title,
    assignee_team_id: s.assigneeTeamId,
    due_date_offset_days: s.offsetDays,
  }));
  const { error: stepErr } = await supabase.from("workflow_steps").insert(rows);
  if (stepErr) return { error: stepErr.message };

  revalidatePath("/workflows");
  return {};
}

export async function deleteWorkflow(workflowId: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const supabase = await createClient();
  const { error } = await supabase.from("workflows").delete().eq("id", workflowId);
  if (error) return { error: error.message };
  revalidatePath("/workflows");
  return {};
}
```

- [ ] **Step 2: Write the builder component**

Create `src/components/workflows/workflow-builder.tsx`:
```tsx
"use client";

import { useState } from "react";
import { useActionState } from "react";
import { createWorkflow } from "@/lib/actions/workflows";
import type { ActionState } from "@/lib/actions/auth";
import type { Team } from "@/lib/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface DraftStep {
  title: string;
  assigneeTeamId: string | null;
  offsetDays: number;
}

export function WorkflowBuilder({ teams }: { teams: Team[] }) {
  const [steps, setSteps] = useState<DraftStep[]>([
    { title: "", assigneeTeamId: null, offsetDays: 0 },
  ]);
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    createWorkflow,
    {}
  );

  const update = (i: number, patch: Partial<DraftStep>) =>
    setSteps((prev) => prev.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">New workflow</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Workflow name</Label>
            <Input id="name" name="name" placeholder="e.g. Client Onboarding" required className="max-w-sm" />
          </div>
          <input type="hidden" name="steps" value={JSON.stringify(steps.filter((s) => s.title))} />
          <div className="space-y-3">
            {steps.map((s, i) => (
              <div key={i} className="flex flex-wrap items-end gap-3 rounded-md border p-3">
                <span className="pb-2 text-sm font-medium text-muted-foreground">Step {i + 1}</span>
                <div>
                  <Label>Title</Label>
                  <Input
                    value={s.title}
                    onChange={(e) => update(i, { title: e.target.value })}
                    placeholder="e.g. Design review"
                  />
                </div>
                <div>
                  <Label>Team</Label>
                  <select
                    className="block h-9 rounded-md border px-2 text-sm"
                    value={s.assigneeTeamId ?? ""}
                    onChange={(e) => update(i, { assigneeTeamId: e.target.value || null })}
                  >
                    <option value="">Any team</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Due offset (days)</Label>
                  <Input
                    type="number"
                    className="w-24"
                    value={s.offsetDays}
                    onChange={(e) => update(i, { offsetDays: parseInt(e.target.value || "0", 10) })}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    negative = before task due date
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSteps((prev) => prev.filter((_, j) => j !== i))}
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSteps((prev) => [...prev, { title: "", assigneeTeamId: null, offsetDays: 0 }])}
            >
              Add step
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save workflow"}
            </Button>
          </div>
          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
        </form>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 3: Write the workflow card and page**

Create `src/components/workflows/workflow-card.tsx`:
```tsx
"use client";

import { deleteWorkflow } from "@/lib/actions/workflows";
import type { Team, Workflow, WorkflowStep } from "@/lib/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function WorkflowCard({
  workflow,
  steps,
  teams,
}: {
  workflow: Workflow;
  steps: WorkflowStep[];
  teams: Team[];
}) {
  const teamName = (id: string | null) =>
    teams.find((t) => t.id === id)?.name ?? "Any team";
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-lg">{workflow.name}</CardTitle>
        <Button
          variant="ghost"
          size="sm"
          className="text-red-600"
          onClick={() => deleteWorkflow(workflow.id)}
        >
          Delete
        </Button>
      </CardHeader>
      <CardContent>
        <ol className="space-y-1 text-sm">
          {steps.map((s) => (
            <li key={s.id} className="flex gap-2">
              <span className="font-medium">{s.position + 1}.</span>
              <span className="flex-1">{s.title}</span>
              <span className="text-muted-foreground">{teamName(s.assignee_team_id)}</span>
              <span className="text-muted-foreground">
                {s.due_date_offset_days === 0
                  ? "on due date"
                  : s.due_date_offset_days < 0
                    ? `${-s.due_date_offset_days}d before`
                    : `${s.due_date_offset_days}d after`}
              </span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
```

Create `src/app/(app)/workflows/page.tsx`:
```tsx
import { getCurrentProfile, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { WorkflowBuilder } from "@/components/workflows/workflow-builder";
import { WorkflowCard } from "@/components/workflows/workflow-card";
import type { Team, Workflow, WorkflowStep } from "@/lib/types/database";

export default async function WorkflowsPage() {
  const profile = await getCurrentProfile();
  requireRole(profile, ["founder", "admin"]);
  const supabase = await createClient();

  const [{ data: workflows }, { data: steps }, { data: teams }] =
    await Promise.all([
      supabase.from("workflows").select("*").order("name"),
      supabase.from("workflow_steps").select("*").order("position"),
      supabase.from("teams").select("*"),
    ]);

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">Workflows</h1>
      <WorkflowBuilder teams={(teams ?? []) as Team[]} />
      <div className="space-y-4">
        {((workflows ?? []) as Workflow[]).map((w) => (
          <WorkflowCard
            key={w.id}
            workflow={w}
            steps={((steps ?? []) as WorkflowStep[]).filter((s) => s.workflow_id === w.id)}
            teams={(teams ?? []) as Team[]}
          />
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Verify**

Run: `npm run build` — Expected: PASS. In dev as founder: create a workflow "Client Onboarding" with steps at offsets -2, 0, +1. Then create a task due 2026-08-10 with that workflow — the tasks list must show 3 child tasks (`↳` prefix) due 2026-08-08, 2026-08-10, 2026-08-11.

- [ ] **Step 5: Commit**

```bash
git add src && git commit -m "feat: workflow builder with relative due date offsets"
```

---

### Task 16: Calendar view

**Files:**
- Create: `src/app/(app)/calendar/page.tsx`

**Interfaces:**
- Consumes: `getCurrentProfile`, tasks select with joins (RLS scopes visibility automatically).
- Produces: `/calendar?month=yyyy-MM` month-grid page.

- [ ] **Step 1: Write the calendar page (server component)**

Create `src/app/(app)/calendar/page.tsx`:
```tsx
import Link from "next/link";
import {
  addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format,
  isSameMonth, parse, startOfMonth, startOfWeek,
} from "date-fns";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import type { Task, TaskState } from "@/lib/types/database";

type CalTask = Task & { state: TaskState };

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const params = await searchParams;
  await getCurrentProfile();
  const supabase = await createClient();

  const monthDate = params.month
    ? parse(params.month, "yyyy-MM", new Date())
    : new Date();
  const gridStart = startOfWeek(startOfMonth(monthDate), { weekStartsOn: 1 });
  const gridEnd = endOfWeek(endOfMonth(monthDate), { weekStartsOn: 1 });

  const { data: tasks } = await supabase
    .from("tasks")
    .select("*, state:task_states(*)")
    .gte("due_date", format(gridStart, "yyyy-MM-dd"))
    .lte("due_date", format(gridEnd, "yyyy-MM-dd"));

  const byDate = new Map<string, CalTask[]>();
  for (const t of (tasks ?? []) as CalTask[]) {
    const list = byDate.get(t.due_date) ?? [];
    list.push(t);
    byDate.set(t.due_date, list);
  }

  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });
  const prev = format(addMonths(monthDate, -1), "yyyy-MM");
  const next = format(addMonths(monthDate, 1), "yyyy-MM");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{format(monthDate, "MMMM yyyy")}</h1>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href={`/calendar?month=${prev}`}>← Prev</Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href={`/calendar?month=${format(new Date(), "yyyy-MM")}`}>Today</Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href={`/calendar?month=${next}`}>Next →</Link>
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-md border bg-border">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="bg-muted p-2 text-center text-xs font-medium">
            {d}
          </div>
        ))}
        {days.map((day) => {
          const key = format(day, "yyyy-MM-dd");
          const dayTasks = byDate.get(key) ?? [];
          return (
            <div
              key={key}
              className={`min-h-24 bg-background p-1 ${
                isSameMonth(day, monthDate) ? "" : "opacity-40"
              }`}
            >
              <p className="mb-1 text-xs text-muted-foreground">{format(day, "d")}</p>
              <div className="space-y-1">
                {dayTasks.slice(0, 3).map((t) => (
                  <Link
                    key={t.id}
                    href="/tasks"
                    className="block truncate rounded px-1 py-0.5 text-xs text-white"
                    style={{ backgroundColor: t.state.color }}
                    title={t.title}
                  >
                    {t.title}
                  </Link>
                ))}
                {dayTasks.length > 3 && (
                  <p className="text-xs text-muted-foreground">
                    +{dayTasks.length - 3} more
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify**

Run: `npm run build` — Expected: PASS. In dev: `/calendar` shows the current month with the workflow tasks from Task 15 on their offset due dates; Prev/Next navigate months.

- [ ] **Step 3: Commit**

```bash
git add src && git commit -m "feat: calendar month view of tasks by due date"
```

---

### Task 17: Dashboard (founder org-wide, admin team-scoped)

**Files:**
- Modify: `src/app/(app)/dashboard/page.tsx` (replace the Task 8 placeholder entirely)
- Create: `src/components/dashboard/kpi-cards.tsx`
- Create: `src/components/dashboard/member-table.tsx`

**Interfaces:**
- Consumes: `computeKpis`, `computeMemberMetrics`, `MetricTask` (Task 5). RLS already scopes which tasks/profiles each role sees; the page additionally filters admin scope explicitly.

- [ ] **Step 1: Write KPI cards**

Create `src/components/dashboard/kpi-cards.tsx`:
```tsx
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Kpis } from "@/lib/utils/metrics";

export function KpiCards({ kpis }: { kpis: Kpis }) {
  const items = [
    { label: "Total tasks", value: String(kpis.total) },
    { label: "Completed", value: String(kpis.completed) },
    { label: "Overdue", value: String(kpis.overdue) },
    {
      label: "On-time rate",
      value: kpis.onTimeRate === null ? "—" : `${Math.round(kpis.onTimeRate * 100)}%`,
    },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((i) => (
        <Card key={i.label}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {i.label}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold">{i.value}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Write the member metrics table**

Create `src/components/dashboard/member-table.tsx`:
```tsx
import type { MemberMetrics } from "@/lib/utils/metrics";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

export function MemberTable({
  rows,
  nameOf,
}: {
  rows: MemberMetrics[];
  nameOf: (id: string) => string;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Member</TableHead>
          <TableHead className="text-right">Assigned</TableHead>
          <TableHead className="text-right">Completed</TableHead>
          <TableHead className="text-right">Overdue</TableHead>
          <TableHead className="text-right">On-time rate</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.assigneeId}>
            <TableCell className="font-medium">{nameOf(r.assigneeId)}</TableCell>
            <TableCell className="text-right">{r.total}</TableCell>
            <TableCell className="text-right">{r.completed}</TableCell>
            <TableCell className={`text-right ${r.overdue > 0 ? "font-medium text-red-600" : ""}`}>
              {r.overdue}
            </TableCell>
            <TableCell className="text-right">
              {r.onTimeRate === null ? "—" : `${Math.round(r.onTimeRate * 100)}%`}
            </TableCell>
          </TableRow>
        ))}
        {rows.length === 0 && (
          <TableRow>
            <TableCell colSpan={5} className="text-center text-muted-foreground">
              No assigned tasks yet
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
}
```

- [ ] **Step 3: Replace the dashboard page**

Replace `src/app/(app)/dashboard/page.tsx` with:
```tsx
import { getCurrentProfile, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { computeKpis, computeMemberMetrics, type MetricTask } from "@/lib/utils/metrics";
import { KpiCards } from "@/components/dashboard/kpi-cards";
import { MemberTable } from "@/components/dashboard/member-table";
import type { Profile, Task, TaskState } from "@/lib/types/database";

type DashTask = Task & { state: TaskState };

export default async function DashboardPage() {
  const profile = await getCurrentProfile();
  requireRole(profile, ["founder", "admin"]);
  const supabase = await createClient();

  const [{ data: tasks }, { data: profiles }] = await Promise.all([
    supabase.from("tasks").select("*, state:task_states(*)"),
    supabase.from("profiles").select("*"),
  ]);

  const all = (profiles ?? []) as Profile[];
  // Admin dashboard covers exactly their members (plus themselves)
  const scopeIds =
    profile.role === "founder"
      ? new Set(all.map((p) => p.id))
      : new Set(
          all
            .filter((p) => p.admin_id === profile.id || p.id === profile.id)
            .map((p) => p.id)
        );

  const metricTasks: MetricTask[] = ((tasks ?? []) as DashTask[])
    .filter((t) => t.assignee_id === null || scopeIds.has(t.assignee_id))
    .map((t) => ({
      assignee_id: t.assignee_id,
      due_date: t.due_date,
      completed_at: t.completed_at,
      is_terminal: t.state.is_terminal,
    }));

  const now = new Date();
  const kpis = computeKpis(metricTasks, now);
  const memberRows = computeMemberMetrics(metricTasks, now).filter((r) =>
    scopeIds.has(r.assigneeId)
  );
  const nameOf = (id: string) =>
    all.find((p) => p.id === id)?.full_name ?? "Unknown";

  const today = now.toISOString().slice(0, 10);
  const overdueTasks = ((tasks ?? []) as DashTask[])
    .filter((t) => !t.state.is_terminal && t.due_date < today)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">
        {profile.role === "founder" ? "Company dashboard" : "Team dashboard"}
      </h1>
      <KpiCards kpis={kpis} />
      <section>
        <h2 className="mb-2 text-lg font-medium">Per-member performance</h2>
        <MemberTable rows={memberRows} nameOf={nameOf} />
      </section>
      {overdueTasks.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-medium text-red-600">Overdue tasks</h2>
          <div className="space-y-2">
            {overdueTasks.map((t) => (
              <div key={t.id} className="flex items-center gap-3 rounded-md border p-3 text-sm">
                <span className="flex-1 font-medium">{t.title}</span>
                <span>{t.assignee_id ? nameOf(t.assignee_id) : "Unassigned"}</span>
                <span className="text-red-600">due {t.due_date}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Verify**

Run: `npm run build` — Expected: PASS. In dev as founder: dashboard shows KPIs matching the tasks created so far; mark a task Done and confirm Completed increments.

- [ ] **Step 5: Commit**

```bash
git add src && git commit -m "feat: founder/admin dashboard with KPIs, member metrics, overdue list"
```

---

### Task 18: Production readiness — README, deploy docs, full E2E

**Files:**
- Create: `README.md`
- Modify: `.env.local.example` (already exists — confirm complete)

**Interfaces:**
- Consumes: everything.

- [ ] **Step 1: Write the README**

Create `README.md`:
```markdown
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

Next.js 15 (App Router) · Supabase (Postgres, Auth, RLS) · Tailwind + shadcn/ui · Zod · date-fns

## Local development

1. Create a Supabase project at https://supabase.com
2. `cp .env.local.example .env.local` and fill in the values
   (Project Settings → API for the URL and keys)
3. Apply migrations:
   ```bash
   npx supabase link --project-ref <PROJECT_REF>
   npx supabase db push
   ```
4. `npm install && npm run dev`
5. Visit http://localhost:3000/signup and create the founder account

## Deployment (Vercel + Supabase Cloud)

1. Push this repo to GitHub and import it in Vercel
2. Set env vars in Vercel: `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
   `NEXT_PUBLIC_SITE_URL` (your production URL)
3. In Supabase → Authentication → URL Configuration set the Site URL to your
   production URL and add `https://<your-domain>/auth/callback` to Redirect URLs
4. **Email deliverability:** Supabase's built-in SMTP is rate-limited and for
   development only. For production invites configure custom SMTP
   (Supabase → Project Settings → Auth → SMTP) with Resend/Postmark/SES.

## Tests

- `npm test` — unit tests (date offsets, permissions, metrics)
- `npm run build` — type-checks and builds
```

- [ ] **Step 2: Full E2E verification (dev server + browser)**

Walk the whole happy path in a browser against the dev server:

1. `/signup` → create founder + org. Expect: land on `/dashboard`.
2. `/settings/states` → seeded states present; add "In Review".
3. `/settings/teams` → create "Design" and "Content" teams.
4. `/settings/members` → invite an admin (use a second real inbox or Supabase Dashboard → Auth → copy the invite link). Open link → `/accept-invite` → set name + password. Expect: lands on `/dashboard`, sidebar has no "Teams" link.
5. As founder → invite a member reporting to that admin. Accept in a third session. Expect: member lands on `/tasks`; sidebar shows only Tasks + Calendar.
6. `/workflows` as founder → create "Client Onboarding": step "Kickoff prep" offset -2, step "Kickoff call" offset 0, step "Follow-up" offset +1.
7. `/settings/clients` → add client "Acme".
8. `/tasks` → New task "Acme onboarding", assignee = member, client = Acme, due date 10 days out, workflow = Client Onboarding. Expect: anchor + 3 child tasks with correctly offset due dates.
9. Sign in as the member. Expect: sees only their own task(s); opening the slide-over shows ONLY the state dropdown (no edit form); change state to Done works.
10. Sign in as the admin. Expect: `/tasks` shows their team's tasks; `/dashboard` shows only their members; member's completed task counted.
11. As founder: `/dashboard` shows org-wide numbers; `/calendar` shows tasks on their due dates.
12. Cross-org isolation: create a second org via `/signup` (different email). Expect: it sees none of org 1's data anywhere.

Expected: every step passes. Fix and re-verify anything that doesn't.

- [ ] **Step 3: Final build, test, commit**

```bash
npm test && npm run build
git add -A && git commit -m "docs: README with setup and deployment guide"
```

---

## Self-Review Notes

- **Spec coverage:** All 11 numbered user requirements map to tasks — roles/RLS (T3/T4), task creation by admin/founder only (T13), teams (T10), task fields (T2/T13), workflows with relative due-date rules (T2/T15/T13), member state changes (T13/T14), configurable states (T9), founder dashboard (T17), org structure with admin-scoped visibility (T3/T11/T17), clients (T12), list + calendar views (T14/T16), onboarding (T6/T7/T11).
- **Field-level rule** ("members change state only") cannot be expressed in RLS; enforced in `changeTaskState` + UI hides the edit form for members. Documented in Tasks 3, 13, 14.
- **Workflow child tasks start unassigned** (steps name a responsible *team*, tasks are assigned to *people*); the admin assigns them from the task list. Documented in Task 13.
- Realtime updates were dropped from v1 scope (YAGNI — `revalidatePath` covers the 20–30-user scale); can be added later.




