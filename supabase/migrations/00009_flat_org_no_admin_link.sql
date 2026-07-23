-- Flat org: members are not linked to a specific admin.
-- Admins see/manage the whole org (except founder profile updates).

update public.profiles set admin_id = null where admin_id is not null;
update public.invitations set admin_id = null where admin_id is not null;

-- profiles: admin may update any non-founder in the org
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (
    org_id = private.current_org_id() and (
      id = auth.uid()
      or private.current_user_role() = 'founder'
      or (
        private.current_user_role() = 'admin'
        and role <> 'founder'
      )
    )
  );

-- tasks: admin sees all org tasks (same as founder for visibility)
drop policy if exists tasks_select on public.tasks;
create policy tasks_select on public.tasks for select to authenticated
  using (
    org_id = private.current_org_id() and (
      private.current_user_role() in ('founder', 'admin')
      or assignee_id = auth.uid()
    )
  );

drop policy if exists tasks_update on public.tasks;
create policy tasks_update on public.tasks for update to authenticated
  using (
    org_id = private.current_org_id() and (
      private.current_user_role() in ('founder', 'admin')
      or assignee_id = auth.uid()
    )
  );

-- task_stages
drop policy if exists task_stages_select on public.task_stages;
create policy task_stages_select on public.task_stages for select to authenticated
  using (
    task_id in (
      select id from public.tasks
      where org_id = private.current_org_id()
        and (
          private.current_user_role() in ('founder', 'admin')
          or assignee_id = auth.uid()
        )
    )
  );

drop policy if exists task_stages_update on public.task_stages;
create policy task_stages_update on public.task_stages for update to authenticated
  using (
    task_id in (
      select id from public.tasks
      where org_id = private.current_org_id()
        and (
          private.current_user_role() in ('founder', 'admin')
          or assignee_id = auth.uid()
        )
    )
  );

-- task_attachments
drop policy if exists task_attachments_select on public.task_attachments;
create policy task_attachments_select on public.task_attachments for select to authenticated
  using (
    task_id in (
      select id from public.tasks
      where org_id = private.current_org_id()
        and (
          private.current_user_role() in ('founder', 'admin')
          or assignee_id = auth.uid()
        )
    )
  );

drop policy if exists task_attachments_insert on public.task_attachments;
create policy task_attachments_insert on public.task_attachments for insert to authenticated
  with check (
    org_id = private.current_org_id()
    and created_by = auth.uid()
    and task_id in (
      select id from public.tasks
      where org_id = private.current_org_id()
        and (
          private.current_user_role() in ('founder', 'admin')
          or assignee_id = auth.uid()
        )
    )
  );

drop policy if exists task_attachments_delete on public.task_attachments;
create policy task_attachments_delete on public.task_attachments for delete to authenticated
  using (
    task_id in (
      select id from public.tasks
      where org_id = private.current_org_id()
        and (
          private.current_user_role() in ('founder', 'admin')
          or assignee_id = auth.uid()
        )
    )
  );

-- storage task-images
drop policy if exists task_images_select on storage.objects;
create policy task_images_select on storage.objects for select to authenticated
  using (
    bucket_id = 'task-images'
    and (storage.foldername(name))[1] = private.current_org_id()::text
    and exists (
      select 1 from public.tasks t
      where t.id::text = (storage.foldername(name))[2]
        and t.org_id = private.current_org_id()
        and (
          private.current_user_role() in ('founder', 'admin')
          or t.assignee_id = auth.uid()
        )
    )
  );

drop policy if exists task_images_insert on storage.objects;
create policy task_images_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'task-images'
    and (storage.foldername(name))[1] = private.current_org_id()::text
    and exists (
      select 1 from public.tasks t
      where t.id::text = (storage.foldername(name))[2]
        and t.org_id = private.current_org_id()
        and (
          private.current_user_role() in ('founder', 'admin')
          or t.assignee_id = auth.uid()
        )
    )
  );

drop policy if exists task_images_delete on storage.objects;
create policy task_images_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'task-images'
    and (storage.foldername(name))[1] = private.current_org_id()::text
    and exists (
      select 1 from public.tasks t
      where t.id::text = (storage.foldername(name))[2]
        and t.org_id = private.current_org_id()
        and (
          private.current_user_role() in ('founder', 'admin')
          or t.assignee_id = auth.uid()
        )
    )
  );
