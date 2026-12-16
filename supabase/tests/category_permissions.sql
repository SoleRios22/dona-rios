-- ONLY in an isolated Supabase-compatible database, as a privileged test role.
-- Requires auth.users, its profile trigger, and auth.uid(). All fixtures roll back.
begin;
do $$
declare f record; v_functions integer := 0;
begin
  if has_table_privilege('anon', 'public.categories', 'INSERT,UPDATE,DELETE')
     or has_table_privilege('authenticated', 'public.categories', 'DELETE') then
    raise exception 'Unexpected category table privileges';
  end if;
  for f in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('save_product_atomic', 'save_product_with_nutrition_image')
  loop
    v_functions := v_functions + 1;
    if has_function_privilege('anon', f.oid, 'EXECUTE')
       or has_function_privilege('authenticated', f.oid, 'EXECUTE')
       or not has_function_privilege('service_role', f.oid, 'EXECUTE') then
      raise exception 'Unexpected product-save function privileges: %', f.oid::regprocedure;
    end if;
  end loop;
  if v_functions <> 2 then raise exception 'Expected exactly two product-save functions, found %', v_functions; end if;
end $$;

insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000101'),
  ('00000000-0000-4000-8000-000000000102');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000101';
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000102', true);
set local role authenticated;
do $$
begin
  begin
    insert into public.categories (slug, name) values ('test-rls-customer', 'Test');
    raise exception 'Non-admin could create a category';
  exception when insufficient_privilege then null;
  end;
  update public.categories set is_active = false where slug = 'keto';
  if found then raise exception 'Non-admin could update a category'; end if;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000101', true);
do $$
begin
  insert into public.categories (slug, name) values ('test-rls-admin', 'Test');
  update public.categories set is_active = false where slug = 'test-rls-admin';
  if not found then raise exception 'Admin could not update a category'; end if;
end $$;
reset role;
rollback;
