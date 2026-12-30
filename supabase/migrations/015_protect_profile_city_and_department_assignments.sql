create or replace function private.current_user_department_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.department_id
  from public.profiles p
  where p.id = (select auth.uid())
  limit 1;
$$;

revoke all on function private.current_user_department_id() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.current_user_department_id() to authenticated;

drop policy if exists "Update own profile preferences" on public.profiles;
create policy "Update own profile preferences"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (
  id = (select auth.uid())
  and role = public.current_user_role()
  and city_id is not distinct from (select private.current_user_city_id())
  and department_id is not distinct from (select private.current_user_department_id())
);
