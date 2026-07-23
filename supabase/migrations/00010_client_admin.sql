-- Optional account admin for a client (org profile with admin/founder role).
alter table public.clients
  add column if not exists admin_id uuid references public.profiles(id) on delete set null;

create index if not exists clients_admin_id_idx on public.clients(admin_id);

comment on column public.clients.admin_id is
  'Optional admin (or founder) responsible for this client; editable.';
