-- Complete initial single-city backfill for legacy operational records.
-- This runs only while exactly one city is registered. With multiple cities,
-- Super Admin must map records explicitly instead of guessing their city.
do $$
declare
  only_city_id uuid;
  city_count integer;
begin
  select count(*), min(id::text)::uuid
    into city_count, only_city_id
  from public.cities;

  if city_count = 1 then
    update public.profiles
       set city_id = only_city_id
     where city_id is null
       and role in ('department_head', 'staff');

    update public.issues
       set city_id = only_city_id
     where city_id is null;

    update public.profiles p
       set city_id = only_city_id
     where p.city_id is null
       and p.role = 'citizen'
       and exists (
         select 1 from public.issues i
         where i.reporter_id = p.id
           and i.city_id = only_city_id
       );
  end if;
end;
$$;