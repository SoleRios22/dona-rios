-- ONLY in an isolated database after applying 20261215_categories.sql.
-- Runs as a privileged test role; all fixtures and changes are rolled back.
begin;
create function pg_temp.save_test(p_id uuid, p_tags text[], p_subs uuid[])
returns uuid language sql as $$
  select public.save_product_with_nutrition_image(
    p_id, 'Prueba categorías', 'test-categorias-' || coalesce(p_id, gen_random_uuid())::text,
    '', '', 100, null, '', '', '', 'cream', null, false, true, 3,
    p_tags, p_subs, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 'test-image'
  );
$$;
do $test$
declare a uuid; b uuid; c uuid; sub uuid := gen_random_uuid(); inactive_snapshot text; active_snapshot text;
begin
  insert into public.subcategories(id,parent_tag,name,slug) values (sub,'keto','Prueba categorías', 'test-' || sub::text);
  a := pg_temp.save_test(null, array['keto','low-carb'], array[sub]);
  b := pg_temp.save_test(null, array['keto'], array[sub]);
  c := pg_temp.save_test(null, array['low-carb'], array[]::uuid[]);
  update public.categories set is_active = false where slug = 'keto';
  select '__category_snapshot__:' || jsonb_object_agg(slug, is_active)::text
    into inactive_snapshot from public.categories;
  perform pg_temp.save_test(a, array['low-carb'], array[]::uuid[]);
  perform pg_temp.save_test(b, array[]::text[], array[]::uuid[]);
  if (select count(*) from public.product_tags where product_id = a and tag in ('keto','low-carb')) <> 2
    or not exists (select 1 from public.product_tags where product_id = b and tag = 'keto')
    or (select count(*) from public.product_subcategories where product_id in (a,b) and subcategory_id = sub) <> 2
    or (select count(*) from public.products where id in (a,b) and is_active) <> 2
    or (select count(*) from public.products where id in (a,b) and nutrition_image_url = 'test-image') <> 2 then
    raise exception 'Inactive assignments, products or nutrition image were not preserved';
  end if;
  -- A stale form may still submit an existing inactive assignment.
  perform pg_temp.save_test(a, array['keto','low-carb'], array[sub]);
  begin
    perform pg_temp.save_test(c, array['low-carb','keto'], array[]::uuid[]);
    raise exception 'New inactive category was accepted';
  exception when raise_exception then
    if sqlerrm <> 'invalid_or_inactive_category' then raise; end if;
  end;
  begin
    perform pg_temp.save_test(c, array['low-carb'], array[sub]);
    raise exception 'New inactive subcategory was accepted';
  exception when raise_exception then
    if sqlerrm <> 'invalid_or_inactive_subcategory' then raise; end if;
  end;
  update public.categories set is_active = true where slug = 'keto';
  -- The form opened while keto was inactive and omitted its assignments.
  -- Reactivation must reject that stale save atomically.
  begin
    perform pg_temp.save_test(a, array['low-carb', inactive_snapshot], array[]::uuid[]);
    raise exception 'Stale category snapshot was accepted';
  exception when raise_exception then
    if sqlerrm <> 'category_state_changed' then raise; end if;
  end;
  if (select count(*) from public.product_tags where product_id in (a,b) and tag = 'keto') <> 2
    or (select count(*) from public.product_subcategories where product_id in (a,b) and subcategory_id = sub) <> 2 then
    raise exception 'Reactivation lost assignments';
  end if;
  if not exists (select 1 from public.product_tags where product_id = a and tag = 'low-carb')
    or not exists (select 1 from public.products where id = a and is_active and nutrition_image_url = 'test-image') then
    raise exception 'Stale save changed the product or other assignments';
  end if;
  -- A freshly opened form may deliberately remove an active category.
  select '__category_snapshot__:' || jsonb_object_agg(slug, is_active)::text
    into active_snapshot from public.categories;
  perform pg_temp.save_test(a, array['low-carb', active_snapshot], array[]::uuid[]);
  if exists (select 1 from public.product_tags where product_id = a and tag = 'keto')
    or not exists (select 1 from public.product_tags where product_id = a and tag = 'low-carb') then
    raise exception 'Fresh form could not remove an active category';
  end if;
  raise notice 'Category assignment tests passed';
end;
$test$;
rollback;
