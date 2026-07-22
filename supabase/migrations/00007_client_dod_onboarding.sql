-- Client onboarding brief + definition of done; task checklist copy of DoD.

alter table public.clients
  add column if not exists definition_of_done text,
  add column if not exists onboarding_brief text;

alter table public.tasks
  add column if not exists definition_of_done jsonb not null default '[]'::jsonb;

comment on column public.clients.definition_of_done is
  'Checklist template (one item per line) copied onto new tasks for this client';
comment on column public.clients.onboarding_brief is
  'Onboarding / brand brief shown on the client detail page';
comment on column public.tasks.definition_of_done is
  'Checklist copied from client at create time: [{text, done}]';
