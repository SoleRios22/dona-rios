begin;

-- The existing admin-only UPDATE policy remains in force.
grant update (emoji) on public.categories to authenticated;

commit;
