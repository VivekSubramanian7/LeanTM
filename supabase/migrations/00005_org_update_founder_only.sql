-- Ensure org updates (including capacity_block_overwork) stay founder-only.
-- Restores founder-only if an earlier draft of 00004 briefly allowed admins.

drop policy if exists org_update on public.organizations;
create policy org_update on public.organizations for update to authenticated
  using (
    id = private.current_org_id()
    and private.current_user_role() = 'founder'
  );
