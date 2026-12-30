-- New complaints must be created through create-issue, which validates GPS city routing.
drop policy if exists "Authenticated users create citizen issues" on public.issues;
