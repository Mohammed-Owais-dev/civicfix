-- City Admin workspace permissions and city-scoped message campaigns.
alter table public.admin_messages
  add column if not exists city_id uuid references public.cities(id) on delete set null;

create index if not exists admin_messages_city_id_created_at_idx
  on public.admin_messages(city_id, created_at desc);

drop policy if exists "City admins update own city details" on public.cities;
create policy "City admins update own city details"
on public.cities for update to authenticated
using (
  id = (select private.current_user_city_id())
  and public.current_user_role() = 'city_admin'
)
with check (
  id = (select private.current_user_city_id())
  and public.current_user_role() = 'city_admin'
);

drop policy if exists "City admins read their sent city messages" on public.admin_messages;
create policy "City admins read their sent city messages"
on public.admin_messages for select to authenticated
using (
  sender_id = (select auth.uid())
  and city_id = (select private.current_user_city_id())
  and public.current_user_role() = 'city_admin'
);

drop policy if exists "City admins read recipients of their city messages" on public.admin_message_recipients;
create policy "City admins read recipients of their city messages"
on public.admin_message_recipients for select to authenticated
using (
  exists (
    select 1 from public.admin_messages m
    where m.id = message_id
      and m.sender_id = (select auth.uid())
      and m.city_id = (select private.current_user_city_id())
  )
  and public.current_user_role() = 'city_admin'
);
