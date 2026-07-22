-- Daily capacity (Well): org policy + per-member max tasks due per day
-- Org capacity toggle remains founder-only via existing org_update RLS.

alter table public.organizations
  add column if not exists capacity_block_overwork boolean not null default false;

alter table public.profiles
  add column if not exists max_tasks_per_day integer null;

alter table public.profiles
  drop constraint if exists profiles_max_tasks_per_day_check;

alter table public.profiles
  add constraint profiles_max_tasks_per_day_check
  check (max_tasks_per_day is null or max_tasks_per_day >= 1);
