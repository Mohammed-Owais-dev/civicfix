-- Trigger functions are internal implementation details, not callable RPC endpoints.
revoke all on function public.notify_city_admin_on_issue_create() from public, anon, authenticated;
revoke all on function public.notify_department_head_on_issue_assignment() from public, anon, authenticated;
