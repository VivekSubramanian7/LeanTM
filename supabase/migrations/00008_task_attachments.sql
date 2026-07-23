-- Task PNG/JPEG attachments via private Storage bucket.

create table if not exists public.task_attachments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null check (mime_type in ('image/png', 'image/jpeg')),
  byte_size bigint not null check (byte_size > 0 and byte_size <= 5242880),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists task_attachments_task_id_idx on public.task_attachments(task_id);
create index if not exists task_attachments_org_id_idx on public.task_attachments(org_id);

alter table public.task_attachments enable row level security;

-- Visibility mirrors parent task (founder / scoped admin / assignee).
create policy task_attachments_select on public.task_attachments for select to authenticated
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

create policy task_attachments_insert on public.task_attachments for insert to authenticated
  with check (
    org_id = private.current_org_id()
    and created_by = auth.uid()
    and task_id in (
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

create policy task_attachments_delete on public.task_attachments for delete to authenticated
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

-- Private bucket: PNG/JPEG, 5MB max.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'task-images',
  'task-images',
  false,
  5242880,
  array['image/png', 'image/jpeg']::text[]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Path layout: {org_id}/{task_id}/{attachment_id}.ext
create policy task_images_select on storage.objects for select to authenticated
  using (
    bucket_id = 'task-images'
    and (storage.foldername(name))[1] = private.current_org_id()::text
    and exists (
      select 1 from public.tasks t
      where t.id::text = (storage.foldername(name))[2]
        and t.org_id = private.current_org_id()
        and (
          private.current_user_role() = 'founder'
          or (private.current_user_role() = 'admin' and (
            t.created_by = auth.uid() or t.assignee_id = auth.uid() or t.assignee_id is null
            or t.assignee_id in (select id from public.profiles where admin_id = auth.uid())
          ))
          or t.assignee_id = auth.uid()
        )
    )
  );

create policy task_images_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'task-images'
    and (storage.foldername(name))[1] = private.current_org_id()::text
    and exists (
      select 1 from public.tasks t
      where t.id::text = (storage.foldername(name))[2]
        and t.org_id = private.current_org_id()
        and (
          private.current_user_role() = 'founder'
          or (private.current_user_role() = 'admin' and (
            t.created_by = auth.uid() or t.assignee_id = auth.uid() or t.assignee_id is null
            or t.assignee_id in (select id from public.profiles where admin_id = auth.uid())
          ))
          or t.assignee_id = auth.uid()
        )
    )
  );

create policy task_images_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'task-images'
    and (storage.foldername(name))[1] = private.current_org_id()::text
    and exists (
      select 1 from public.tasks t
      where t.id::text = (storage.foldername(name))[2]
        and t.org_id = private.current_org_id()
        and (
          private.current_user_role() = 'founder'
          or (private.current_user_role() = 'admin' and (
            t.created_by = auth.uid() or t.assignee_id = auth.uid() or t.assignee_id is null
            or t.assignee_id in (select id from public.profiles where admin_id = auth.uid())
          ))
          or t.assignee_id = auth.uid()
        )
    )
  );
