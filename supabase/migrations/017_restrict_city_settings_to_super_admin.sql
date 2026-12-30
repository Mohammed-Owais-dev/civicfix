-- City configuration is managed only by Super Admins.
drop policy if exists "City admins update own city details" on public.cities;

drop policy if exists "Super admins update city settings" on public.cities;
create policy "Super admins update city settings"
on public.cities
for update
to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

comment on policy "Super admins update city settings" on public.cities
is 'Only Super Admins can change city configuration and settings.';
