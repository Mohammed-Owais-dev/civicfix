-- City Admin foundation. Existing rows remain valid; city assignment is explicit.
create table if not exists public.cities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  state text,
  created_at timestamptz not null default now(),
  is_active boolean not null default true,
  constraint cities_name_state_unique unique (name, state)
);

alter table public.profiles add column if not exists city_id uuid references public.cities(id) on delete set null;
alter table public.departments add column if not exists city_id uuid references public.cities(id) on delete set null;
alter table public.issues add column if not exists city_id uuid references public.cities(id) on delete set null;

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role = any (array['citizen','staff','department_head','city_admin','admin']));

create index if not exists profiles_city_id_idx on public.profiles(city_id);
create index if not exists departments_city_id_idx on public.departments(city_id);
create index if not exists issues_city_id_idx on public.issues(city_id);

create schema if not exists private;
create or replace function private.current_user_city_id()
returns uuid language sql stable security definer set search_path = ''
as $$
  select p.city_id from public.profiles p where p.id = (select auth.uid()) limit 1;
$$;
revoke all on function private.current_user_city_id() from public;
grant usage on schema private to authenticated;
grant execute on function private.current_user_city_id() to authenticated;

alter table public.cities enable row level security;
drop policy if exists "Signed-in users read their city" on public.cities;
create policy "Signed-in users read their city" on public.cities for select to authenticated
using (id = (select private.current_user_city_id()) or exists (
  select 1 from public.profiles p where p.id = (select auth.uid()) and public.current_user_role() = 'admin'
));

drop policy if exists "City admins read all city profiles" on public.profiles;
create policy "City admins read all city profiles"
on public.profiles for select to authenticated
using (
  city_id = (select private.current_user_city_id())
  and public.current_user_role() = 'city_admin'
);

drop policy if exists "City admins read city profiles" on public.profiles;
create policy "City admins read city profiles" on public.profiles for select to authenticated
using (city_id = (select private.current_user_city_id()) and exists (
  select 1 where public.current_user_role() = 'city_admin'
));

drop policy if exists "City admins create city departments" on public.departments;
create policy "City admins create city departments" on public.departments for insert to authenticated
with check (city_id = (select private.current_user_city_id()) and exists (
  select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'city_admin'
));

drop policy if exists "City admins update city departments" on public.departments;
create policy "City admins update city departments" on public.departments for update to authenticated
using (city_id = (select private.current_user_city_id()) and exists (
  select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'city_admin'
))
with check (city_id = (select private.current_user_city_id()));

drop policy if exists "City admins update city complaints" on public.issues;
create policy "City admins update city complaints" on public.issues for update to authenticated
using (city_id = (select private.current_user_city_id()) and exists (
  select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'city_admin'
))
with check (city_id = (select private.current_user_city_id()));

-- New reports inherit the city assigned to their reporter, when one exists.
create or replace function public.set_issue_city_from_reporter()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.city_id is null and new.reporter_id is not null then
    select p.city_id into new.city_id from public.profiles p where p.id = new.reporter_id;
  end if;
  return new;
end;
$$;
drop trigger if exists set_issue_city_from_reporter on public.issues;
create trigger set_issue_city_from_reporter before insert on public.issues
for each row execute function public.set_issue_city_from_reporter();

comment on table public.cities is 'Cities managed by CivicFix. City Admin profiles are assigned through profiles.city_id.';
