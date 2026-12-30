-- CivicFix city complaint routing and role boundaries.
create unique index if not exists profiles_one_city_admin_per_city
  on public.profiles(city_id)
  where role = 'city_admin' and city_id is not null;

alter table public.profiles drop constraint if exists profiles_city_admin_requires_city;
alter table public.profiles add constraint profiles_city_admin_requires_city
  check (role <> 'city_admin' or city_id is not null);

drop policy if exists "Internal roles read profiles" on public.profiles;
drop policy if exists "City admins read city profiles" on public.profiles;
drop policy if exists "City admins read all city profiles" on public.profiles;
create policy "Internal roles read scoped profiles"
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or public.current_user_role() = 'admin'
  or (public.current_user_role() = 'city_admin' and city_id = (select private.current_user_city_id()))
  or (
    public.current_user_role() in ('department_head','staff')
    and city_id = (select private.current_user_city_id())
    and department_id = (select p.department_id from public.profiles p where p.id = (select auth.uid()))
  )
);

drop policy if exists "Public read issues" on public.issues;
create policy "Anonymous public issue feed" on public.issues for select to anon using (true);
create policy "Authenticated users read scoped issues"
on public.issues for select to authenticated
using (
  public.current_user_role() in ('admin','citizen')
  or (public.current_user_role() = 'city_admin' and city_id = (select private.current_user_city_id()))
  or (
    public.current_user_role() = 'department_head'
    and city_id = (select private.current_user_city_id())
    and department_id = (select p.department_id from public.profiles p where p.id = (select auth.uid()))
  )
  or (
    public.current_user_role() = 'staff'
    and city_id = (select private.current_user_city_id())
    and assigned_staff_id = (select auth.uid())
  )
);

drop policy if exists "Staff/DeptHead/Admin update issues" on public.issues;
drop policy if exists "City admins update city complaints" on public.issues;
create policy "City admins update complaints in their city"
on public.issues for update to authenticated
using (public.current_user_role() = 'city_admin' and city_id = (select private.current_user_city_id()))
with check (
  public.current_user_role() = 'city_admin'
  and city_id = (select private.current_user_city_id())
  and (department_id is null or exists (
    select 1 from public.departments d where d.id = department_id and d.city_id = (select private.current_user_city_id())
  ))
  and (assigned_staff_id is null or exists (
    select 1 from public.profiles p where p.id = assigned_staff_id
      and p.role = 'staff' and p.city_id = (select private.current_user_city_id())
      and p.department_id is not distinct from department_id
  ))
);

create policy "Department heads update their department complaints"
on public.issues for update to authenticated
using (
  public.current_user_role() = 'department_head'
  and city_id = (select private.current_user_city_id())
  and department_id = (select p.department_id from public.profiles p where p.id = (select auth.uid()))
)
with check (
  public.current_user_role() = 'department_head'
  and city_id = (select private.current_user_city_id())
  and department_id = (select p.department_id from public.profiles p where p.id = (select auth.uid()))
  and (assigned_staff_id is null or exists (
    select 1 from public.profiles p where p.id = assigned_staff_id
      and p.role = 'staff' and p.city_id = (select private.current_user_city_id())
      and p.department_id = department_id
  ))
);

create policy "Staff update only assigned complaints"
on public.issues for update to authenticated
using (
  public.current_user_role() = 'staff'
  and assigned_staff_id = (select auth.uid())
  and city_id = (select private.current_user_city_id())
)
with check (
  public.current_user_role() = 'staff'
  and assigned_staff_id = (select auth.uid())
  and city_id = (select private.current_user_city_id())
);

create or replace function public.notify_city_admin_on_issue_create()
returns trigger language plpgsql security definer set search_path = 'pg_catalog', 'public'
as $$
begin
  if new.city_id is not null then
    insert into public.notifications(user_id, issue_id, type, title, message)
    select p.id, new.id, 'issue_assigned', 'New complaint received',
      'A new complaint "' || left(new.title, 100) || '" has been submitted in your city and is awaiting verification.'
    from public.profiles p where p.role = 'city_admin' and p.city_id = new.city_id;
  end if;
  return new;
end;
$$;
drop trigger if exists issues_notify_city_admin on public.issues;
create trigger issues_notify_city_admin after insert on public.issues
for each row execute function public.notify_city_admin_on_issue_create();

create or replace function public.notify_department_head_on_issue_assignment()
returns trigger language plpgsql security definer set search_path = 'pg_catalog', 'public'
as $$
begin
  if new.department_id is not null and new.department_id is distinct from old.department_id then
    insert into public.notifications(user_id, issue_id, type, title, message)
    select p.id, new.id, 'issue_assigned', 'Complaint assigned to your department',
      'The City Admin routed "' || left(new.title, 100) || '" to your department. Review it and assign a staff member.'
    from public.profiles p
    where p.role = 'department_head' and p.department_id = new.department_id and p.city_id = new.city_id;
  end if;
  return new;
end;
$$;
drop trigger if exists issues_notify_department_head on public.issues;
create trigger issues_notify_department_head after update of department_id on public.issues
for each row execute function public.notify_department_head_on_issue_assignment();

comment on index public.profiles_one_city_admin_per_city is 'Enforces at most one City Admin profile per city.';
