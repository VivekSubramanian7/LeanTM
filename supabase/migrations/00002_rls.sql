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
