-- Restrict City Admin complaint assignments to departments and staff in their city.
drop policy if exists "City admins update city complaints" on public.issues;
create policy "City admins update city complaints"
on public.issues for update to authenticated
using (
  city_id = (select private.current_user_city_id())
  and public.current_user_role() = 'city_admin'
)
with check (
  city_id = (select private.current_user_city_id())
  and public.current_user_role() = 'city_admin'
  and (
    department_id is null
    or exists (
      select 1 from public.departments d
      where d.id = department_id
        and d.city_id = (select private.current_user_city_id())
    )
  )
  and (
    assigned_staff_id is null
    or exists (
      select 1 from public.profiles p
      where p.id = assigned_staff_id
        and p.city_id = (select private.current_user_city_id())
        and p.role = 'staff'
        and p.department_id is not distinct from department_id
    )
  )
);
