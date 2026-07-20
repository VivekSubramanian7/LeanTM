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
