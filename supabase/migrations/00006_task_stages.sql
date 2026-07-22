-- Single-task workflow stages: content fields, current_step_id, task_stages.
-- Migrates legacy parent/child workflow tasks into task_stages, then deletes children.

alter table public.tasks
  add column if not exists current_step_id uuid references public.workflow_steps(id) on delete set null,
  add column if not exists caption text,
  add column if not exists subcopy text,
  add column if not exists feed text,
  add column if not exists notes text,
  add column if not exists posted_link text;

create table if not exists public.task_stages (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  workflow_step_id uuid not null references public.workflow_steps(id) on delete cascade,
  assignee_id uuid references public.profiles(id) on delete set null,
  due_date date not null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (task_id, workflow_step_id)
);

create index if not exists task_stages_task_id_idx on public.task_stages(task_id);
create index if not exists tasks_current_step_id_idx on public.tasks(current_step_id);

alter table public.task_stages enable row level security;

-- Same visibility as parent task (via task_id → tasks.org_id + role rules mirrored loosely:
-- org members who can see the task can see/update stages; write restricted like tasks).
create policy task_stages_select on public.task_stages for select to authenticated
  using (
    task_id in (
      select id from public.tasks
      where org_id = private.current_org_id()
        and (
          private.current_user_role() = 'founder'
          or (private.current_user_role() = 'admin' and (
            created_by = auth.uid() or assignee_id = auth.uid() or assignee_id is null
            or assignee_id in (select id from public.profiles where admin_id = auth.uid())
          ))
          or assignee_id = auth.uid()
        )
    )
  );

create policy task_stages_insert on public.task_stages for insert to authenticated
  with check (
    task_id in (
      select id from public.tasks
      where org_id = private.current_org_id()
        and private.current_user_role() in ('founder', 'admin')
    )
  );

create policy task_stages_update on public.task_stages for update to authenticated
  using (
    task_id in (
      select id from public.tasks
      where org_id = private.current_org_id()
        and (
          private.current_user_role() = 'founder'
          or (private.current_user_role() = 'admin' and (
            created_by = auth.uid() or assignee_id = auth.uid() or assignee_id is null
            or assignee_id in (select id from public.profiles where admin_id = auth.uid())
          ))
          or assignee_id = auth.uid()
        )
    )
  );

create policy task_stages_delete on public.task_stages for delete to authenticated
  using (
    task_id in (
      select id from public.tasks
      where org_id = private.current_org_id()
        and private.current_user_role() in ('founder', 'admin')
    )
  );

-- Migrate: for each parent with workflow children, build task_stages from steps/children.
do $$
declare
  parent record;
  child record;
  step_rec record;
  first_step_id uuid;
  active_step_id uuid;
begin
  for parent in
    select distinct t.id as task_id, t.workflow_id, t.due_date, t.org_id
    from public.tasks t
    where t.parent_task_id is null
      and t.workflow_id is not null
      and exists (select 1 from public.tasks c where c.parent_task_id = t.id)
  loop
    first_step_id := null;
    active_step_id := null;

    for step_rec in
      select ws.*
      from public.workflow_steps ws
      where ws.workflow_id = parent.workflow_id
      order by ws.position
    loop
      if first_step_id is null then
        first_step_id := step_rec.id;
      end if;

      select c.* into child
      from public.tasks c
      where c.parent_task_id = parent.task_id
        and c.workflow_step_position = step_rec.position
      limit 1;

      insert into public.task_stages (task_id, workflow_step_id, assignee_id, due_date, completed_at)
      values (
        parent.task_id,
        step_rec.id,
        child.assignee_id,
        coalesce(child.due_date, parent.due_date),
        case when child.workflow_gate = 'done' then coalesce(child.completed_at, now()) else null end
      )
      on conflict (task_id, workflow_step_id) do nothing;

      if child.workflow_gate = 'active' then
        active_step_id := step_rec.id;
      end if;
    end loop;

    update public.tasks
    set
      current_step_id = coalesce(active_step_id, first_step_id),
      assignee_id = coalesce(
        (select ts.assignee_id from public.task_stages ts
         where ts.task_id = parent.task_id and ts.workflow_step_id = coalesce(active_step_id, first_step_id)),
        assignee_id
      )
    where id = parent.task_id;
  end loop;

  -- Also attach stages for workflow parents that somehow have no children yet
  for parent in
    select t.id as task_id, t.workflow_id, t.due_date
    from public.tasks t
    where t.parent_task_id is null
      and t.workflow_id is not null
      and t.current_step_id is null
      and not exists (select 1 from public.task_stages ts where ts.task_id = t.id)
  loop
    first_step_id := null;
    for step_rec in
      select ws.*
      from public.workflow_steps ws
      where ws.workflow_id = parent.workflow_id
      order by ws.position
    loop
      if first_step_id is null then
        first_step_id := step_rec.id;
      end if;
      insert into public.task_stages (task_id, workflow_step_id, due_date)
      values (
        parent.task_id,
        step_rec.id,
        (parent.due_date::date + (step_rec.due_date_offset_days || ' days')::interval)::date
      )
      on conflict (task_id, workflow_step_id) do nothing;
    end loop;
    update public.tasks set current_step_id = first_step_id where id = parent.task_id;
  end loop;

  delete from public.tasks where parent_task_id is not null;
end $$;
