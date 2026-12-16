-- Read-only: run in the SQL editor for the confirmed project before review.
select p.oid::regprocedure as funcion, pg_get_userbyid(p.proowner) as propietario,
       p.prosecdef as security_definer, p.proacl as acl,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_puede_ejecutar,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_puede_ejecutar,
       has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_puede_ejecutar,
       exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
               where a.grantee = 0 and a.privilege_type = 'EXECUTE') as public_puede_ejecutar
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('save_product_atomic', 'save_product_with_nutrition_image')
order by p.oid::regprocedure::text;
