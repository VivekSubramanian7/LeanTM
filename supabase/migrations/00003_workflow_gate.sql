-- Sequential workflow handoff gates on child tasks
alter table public.tasks
  add column if not exists workflow_gate text
  check (workflow_gate is null or workflow_gate in ('pending','active','done'));

-- Backfill existing workflow children per parent
with ranked as (
  select
    t.id,
    t.parent_task_id,
    t.workflow_step_position,
    coalesce(s.is_terminal, false) as is_terminal,
    row_number() over (
      partition by t.parent_task_id
      order by t.workflow_step_position nulls last, t.created_at
    ) as rn,
    bool_and(coalesce(s.is_terminal, false)) over (
      partition by t.parent_task_id
    ) as all_done
  from public.tasks t
  left join public.task_states s on s.id = t.state_id
  where t.parent_task_id is not null
),
gates as (
  select
    id,
    case
      when is_terminal then 'done'
      when all_done then 'done'
      when rn = (
        select min(r2.rn)
        from ranked r2
        where r2.parent_task_id = ranked.parent_task_id
          and not r2.is_terminal
      ) then 'active'
      when rn < (
        select min(r2.rn)
        from ranked r2
        where r2.parent_task_id = ranked.parent_task_id
          and not r2.is_terminal
      ) then 'done'
      else 'pending'
    end as workflow_gate
  from ranked
)
update public.tasks t
set workflow_gate = g.workflow_gate
from gates g
where t.id = g.id;
