begin;

-- The existing admin-only UPDATE policy remains in force.
grant update (name) on public.categories to authenticated;

commit;
