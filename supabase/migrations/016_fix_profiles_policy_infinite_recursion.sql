drop policy if exists "Internal roles read scoped profiles" on public.profiles;

create policy "Internal roles read scoped profiles"
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or public.current_user_role() = 'admin'
  or (
    public.current_user_role() = 'city_admin'
    and city_id = (select private.current_user_city_id())
  )
  or (
    public.current_user_role() = 'department_head'
    and city_id = (select private.current_user_city_id())
    and department_id = (select private.current_user_department_id())
  )
  or (
    public.current_user_role() = 'staff'
    and city_id = (select private.current_user_city_id())
    and department_id = (select private.current_user_department_id())
  )
);
