-- Backfill legacy departments only when exactly one city exists.
-- If multiple cities are registered, leave records untouched for explicit mapping.
do $$
declare
  only_city_id uuid;
  city_count integer;
begin
  select count(*), min(id::text)::uuid
    into city_count, only_city_id
  from public.cities;

  if city_count = 1 then
    update public.departments
       set city_id = only_city_id
     where city_id is null;
  end if;
end;
$$;
